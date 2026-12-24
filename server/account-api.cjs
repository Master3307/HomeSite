require("./services/processLog.cjs").capture("accounts");
require("dotenv").config();
const { origin, rawOrigin, isOwnOrigin } = require("./config.cjs");

const path = require("node:path");

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const chunkBodyParser = express.raw({
  type: "application/octet-stream",
  limit: "60mb",
});

const { registerDiscordOAuth } = require("./services/discordOAuth.cjs");
const {
  registerFdcWeb,
  canCreateFdc,
  LARGE_BODY_PATHS,
} = require("./services/fdcWeb.cjs");
const { registerSetup } = require("./services/setupWeb.cjs");
const { registerBongo } = require("./services/bongoWeb.cjs");
const { registerLobbyCat } = require("./services/lobbyCat.cjs");
const { registerMembers } = require("./services/members.cjs");
const { registerEmailAuth } = require("./services/emailAuth.cjs");
const { registerModeration } = require("./services/moderation.cjs");
const { registerPush } = require("./services/push.cjs");
const { registerEmailUnsubscribe } = require("./services/emailUnsubscribe.cjs");
const { registerBirthdaysWeb } = require("./services/birthdaysWeb.cjs");
const { isValidInternalKey } = require("./services/internalKey.cjs");
const { createActivityLog } = require("./services/activityLog.cjs");
const { registerAdminBackup } = require("./services/adminBackup.cjs");
const { registerHub, hubSessionOf } = require("./services/hub.cjs");
const { registerDashWeb } = require("./services/dashWeb.cjs");

const PORT = Number(process.env.ACCOUNT_API_PORT || 3002);

// Default http://localhost:5173 (config/settings.cjs); set it with pnpm setup:gui.
const FRONTEND_ORIGIN = origin("FRONTEND_ORIGIN");

const allowedOrigins = new Set(
  [
    FRONTEND_ORIGIN,
    // The profile API's /<id>-ui pages log in to the hub from there: the gateway's address and the old one (an alias).
    origin("API_ORIGIN"),
    rawOrigin("PROFILE_API_ORIGIN"),
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ].filter(Boolean),
);

// The hub's terminal (services/hub.cjs) only takes `allowedOrigins`: a shell isn't for every subdomain.
const isTrustedOrigin = (value) => allowedOrigins.has(value) || isOwnOrigin(value);

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function corsOrigin(origin, callback) {
  if (!origin || isTrustedOrigin(origin)) {
    return callback(null, true);
  }

  console.warn(`[Account API] Blocked CORS origin: ${origin}`);

  return callback(new Error(`CORS origin not allowed: ${origin}`));
}

const corsOptions = {
  origin: corsOrigin,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "X-Requested-With",
    "X-Admin-Key",
    "X-Backup-Key",
    "X-Admin-Unlock",
    "X-Upload-Id",
  ],
  exposedHeaders: [
    "Content-Disposition",
    "Content-Length",
    "X-Backup-Files",
  ],
  optionsSuccessStatus: 204,
};

function requireTrustedMutation(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // Server-to-server calls from the bot (/internal/*) prove themselves with the internal key instead.
  if (
    req.path.startsWith("/internal/") &&
    isValidInternalKey(req.get("X-Internal-Key"))
  ) {
    return next();
  }

  // One-click unsubscribe (RFC 8058) from mail providers: the signed token in the link is the
  // only authority (no cookies are used), so it can't be forged from another site.
  if (req.path === "/email/unsubscribe") {
    return next();
  }

  const origin = req.get("Origin");

  if (!origin || !isTrustedOrigin(origin)) {
    return res.status(403).json({
      error: "Invalid request origin.",
    });
  }

  if (req.get("X-Requested-With") !== "homesite-web") {
    return res.status(403).json({
      error: "Missing or invalid CSRF request header.",
    });
  }

  return next();
}

const app = express();

app.set("trust proxy", 1);

app.use(cors(corsOptions));

app.options(/.*/, cors(corsOptions));

// Routes with uploads (LARGE_BODY_PATHS) parse their own, larger bodies.
const jsonParser = express.json();
// Settings carry the /dash (130 kB for everyone, more for the owner; accountPrefs.cjs checks per person).
const settingsParser = express.json({ limit: "4mb" });
// A whole note going back into the vault (dashMcpAdapters.cjs takes 1 MB).
const NOTE_SAVE = /^\/dash\/integrations\/int-[A-Za-z0-9-]{8,60}\/save$/;
app.use((req, res, next) =>
  LARGE_BODY_PATHS.has(req.path)
    ? next()
    : req.path === "/account/settings" || NOTE_SAVE.test(req.path)
      ? settingsParser(req, res, next)
      : jsonParser(req, res, next),
);

app.use(cookieParser());

app.use(requireTrustedMutation);

// Append-only activity log (server/services/db/activity-log.jsonl).
const activity = createActivityLog(path.join(__dirname, "services", "db"));

// Filled in once moderation is registered: banned people can't log in.
const loginGate = { banned: () => false };
const accounts = registerDiscordOAuth(app, {
  activity,
  isBanned: (discordId) => loginGate.banned(discordId),
});

// Moderation comes later (it needs the members); FDC asks for it when used.
let moderationRef = null;
registerFdcWeb(app, {
  ...accounts,
  activity,
  getModeration: () => moderationRef,
});
// /dash feeds, fetched for logged-in people (public addresses only).
registerDashWeb(app, { ...accounts, activity });
// The /card setup's Network page: the visitor's own connection (nothing stored).
registerSetup(app);
const adminSettings = registerAdminBackup(app, {
  ...accounts,
  activity,
  hubSessionOf,
});
registerLobbyCat(app, accounts);
const emailAuth = registerEmailAuth(app, {
  ...accounts,
  activity,
  isBanned: (discordId) => loginGate.banned(discordId),
});
const members = registerMembers(app, { ...accounts, activity, emailAuth });
// Push notifications to the browsers / app installs people turned it on for.
const push = registerPush(app, accounts);
const moderation = registerModeration(app, {
  ...accounts,
  activity,
  members,
  push,
});
moderationRef = moderation;
registerEmailUnsubscribe(app, { ...accounts, activity });
registerBirthdaysWeb(app, {
  ...accounts,
  activity,
  members,
  getModeration: () => moderation,
});
members.attachModeration(moderation);
loginGate.banned = (discordId) => {
  try {
    return Boolean(moderation.standing(discordId).banned);
  } catch {
    return false;
  }
};
const hub = registerHub(app, { ...accounts, activity, allowedOrigins });
// Bongo Cat assets, the lobby cat's wardrobe and favourites.
registerBongo(app, {
  ...accounts,
  activity,
  canEdit: canCreateFdc,
  isAdmin: (req) => hub.isHub(req) || adminSettings.isUnlocked(req),
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "accounts",
    allowedOrigins: [...allowedOrigins],
  });
});

app.use((error, _req, res, _next) => {
  if (error?.message?.startsWith("CORS origin not allowed:")) {
    return res.status(403).json({
      error: error.message,
    });
  }

  // Client errors from middleware, e.g. body-parser's 413 "entity.too.large".
  const status = Number(error?.status || error?.statusCode);

  if (status >= 400 && status < 500) {
    return res.status(status).json({
      error: error.expose && error.message ? error.message : "Bad request.",
    });
  }

  console.error("[Account API] Unhandled error:", error);

  return res.status(500).json({
    error: "Internal server error.",
  });
});

// A stray rejection in a background job is logged; the API (and the hub
// terminals it serves) stays up.
process.on("unhandledRejection", (error) => {
  console.error("[Account API] Unhandled promise rejection:", error);
});

const server = app.listen(PORT, "127.0.0.1", () => {
  console.log(`[Account API] Listening on http://127.0.0.1:${PORT}`);
  console.log(`[Account API] Allowed frontend origin: ${FRONTEND_ORIGIN}`);
});

// WebSockets for the /hub terminal.
hub.attach(server);
