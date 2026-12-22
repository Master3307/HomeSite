const crypto = require("node:crypto");

const { httpError } = require("./http.cjs");

/*
 * /dash integrations whose service speaks MCP over HTTPS with OAuth (Food
 * Tracker, MasterVault): connecting without a password or key (the person
 * allows it on the service's own page), and calling its tools.
 *
 *   discover(request, url)    the service's OAuth addresses (RFC 8414), all on its own origin
 *   begin / exchange          authorization code + PKCE (S256), client registered on the fly (RFC 7591)
 *   callTool(ctx, name, args) one tool, its structured answer (or its text)
 *
 * Only the refresh token and the client id are kept (sealed, like every
 * integration secret). Access tokens live an hour in memory. Refresh tokens
 * change with every use, so refreshing happens once at a time per integration.
 */

// Accepted by every OAuth server for command line clients; used when a service refuses our own address (the person copies the address back).
const LOOPBACK = "http://localhost:33418/homesite";

const access = new Map(); // integration id -> { token, until }
const refreshing = new Map(); // integration id -> promise

const base64url = (buffer) => buffer.toString("base64url");
const parse = (answer) => {
  try {
    return JSON.parse(answer.buffer.toString("utf8"));
  } catch {
    return {};
  }
};

async function discover(ctx) {
  const origin = new URL(ctx.url).origin;
  const answer = await ctx.request("/.well-known/oauth-authorization-server", { raw: true });
  const data = parse(answer);
  const own = (value) => {
    try {
      return new URL(value).origin === origin ? value : null;
    } catch {
      return null;
    }
  };
  const found = { authorize: own(data.authorization_endpoint), token: own(data.token_endpoint), register: own(data.registration_endpoint) };
  if (answer.status >= 400 || !found.authorize || !found.token || !found.register) throw httpError(400, "That address doesn't offer a connection (is it the right one, and is AI / app access switched on there?).");
  return found;
}

/* A path of the service from one of its own (checked) addresses. */
const pathOf = (address) => {
  const url = new URL(address);
  return `${url.pathname}${url.search}`;
};

async function register(ctx, endpoints, redirectUri) {
  const answer = await ctx.request(pathOf(endpoints.register), { method: "POST", raw: true, json: { client_name: "HomeSite", redirect_uris: [redirectUri], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" } });
  const data = parse(answer);
  return { clientId: answer.status < 400 && typeof data.client_id === "string" ? data.client_id : null, refused: data.error === "invalid_redirect_uri", status: answer.status };
}

/** Starts a connection: { address (to open), manual, pending (kept on the server until it comes back) }. */
async function begin(ctx, callback) {
  const endpoints = await discover(ctx);
  let redirectUri = callback;
  let client = await register(ctx, endpoints, redirectUri);
  if (client.refused) {
    redirectUri = LOOPBACK;
    client = await register(ctx, endpoints, redirectUri);
  }
  if (!client.clientId) throw httpError(client.status === 429 ? 429 : 502, client.status === 429 ? "Too many tries there. Wait a while and connect again." : "The service refused the connection.");
  const verifier = base64url(crypto.randomBytes(48));
  const state = base64url(crypto.randomBytes(32));
  const address = new URL(endpoints.authorize);
  for (const [key, value] of Object.entries({
    response_type: "code",
    client_id: client.clientId,
    redirect_uri: redirectUri,
    code_challenge: base64url(crypto.createHash("sha256").update(verifier).digest()),
    code_challenge_method: "S256",
    state,
    resource: `${new URL(ctx.url).origin}/mcp`,
  }))
    address.searchParams.set(key, value);
  return { address: address.href, state, manual: redirectUri === LOOPBACK, pending: { clientId: client.clientId, redirectUri, verifier, token: endpoints.token } };
}

const keep = (id, data) => access.set(id, { token: data.access_token, until: Date.now() + (Math.min(86_400, Math.max(60, Number(data.expires_in) || 3600)) - 30) * 1000 });

/** The code that came back -> the secrets to save. */
async function exchange(ctx, pending, code) {
  const answer = await ctx.request(pathOf(pending.token), { method: "POST", raw: true, form: { grant_type: "authorization_code", code, redirect_uri: pending.redirectUri, client_id: pending.clientId, code_verifier: pending.verifier } });
  const data = parse(answer);
  if (answer.status >= 400 || !data.access_token || !data.refresh_token) throw httpError(400, "The connection wasn't confirmed (it's only valid for a short time). Connect again.");
  keep(ctx.id, data);
  return { clientId: pending.clientId, tokenPath: pathOf(pending.token), refreshToken: data.refresh_token };
}

function refresh(ctx) {
  const running = refreshing.get(ctx.id);
  if (running) return running;
  const job = (async () => {
    // From the database: another request may have changed it since this one started.
    const secrets = ctx.freshSecrets();
    if (!secrets.refreshToken) throw httpError(409, "This integration has to be connected again.");
    const answer = await ctx.request(secrets.tokenPath, { method: "POST", raw: true, form: { grant_type: "refresh_token", refresh_token: secrets.refreshToken, client_id: secrets.clientId } });
    const data = parse(answer);
    if (answer.status === 400 || answer.status === 401) throw httpError(409, "The connection was ended there. Connect the integration again.");
    if (answer.status >= 400 || !data.access_token) throw httpError(502, `The service answered ${answer.status}.`);
    if (data.refresh_token) ctx.saveSecrets({ ...secrets, refreshToken: data.refresh_token });
    keep(ctx.id, data);
    return data.access_token;
  })().finally(() => refreshing.delete(ctx.id));
  refreshing.set(ctx.id, job);
  return job;
}

let calls = 0;
async function callTool(ctx, name, args = {}, { retry = true } = {}) {
  const known = access.get(ctx.id);
  const token = known && known.until > Date.now() ? known.token : await refresh(ctx);
  calls += 1;
  const clean = Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined && value !== null));
  const answer = await ctx.request("/mcp", { method: "POST", raw: true, headers: { Authorization: `Bearer ${token}` }, json: { jsonrpc: "2.0", id: calls, method: "tools/call", params: { name, arguments: clean } } });
  if (answer.status === 401 && retry) {
    access.delete(ctx.id);
    return callTool(ctx, name, args, { retry: false });
  }
  if (answer.status >= 400) throw httpError(answer.status === 429 ? 429 : 502, answer.status === 429 ? "Too many requests there. Try again in a minute." : `The service answered ${answer.status}.`);
  const { result, error } = parse(answer);
  if (error || !result) throw httpError(502, error?.message ?? "The service gave no answer.");
  const text = (result.content ?? []).filter((part) => part.type === "text").map((part) => part.text).join("\n");
  if (result.isError) throw httpError(400, text.slice(0, 500) || "The service refused that.");
  return result.structuredContent ?? text;
}

const forgetAccess = (id) => access.delete(id);

module.exports = { begin, exchange, callTool, forgetAccess };
