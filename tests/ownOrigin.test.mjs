import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import config from "../server/config.cjs";

const before = process.env.AUTH_COOKIE_DOMAIN;
afterEach(() => {
  if (before === undefined) delete process.env.AUTH_COOKIE_DOMAIN;
  else process.env.AUTH_COOKIE_DOMAIN = before;
});

test("every https address on the login cookie's domain is ours", () => {
  process.env.AUTH_COOKIE_DOMAIN = "example.org";
  for (const origin of ["https://example.org", "https://card.example.org", "https://a.b.example.org"]) assert.equal(config.isOwnOrigin(origin), true, origin);
});

test("lookalikes, http, ports and nonsense are not", () => {
  process.env.AUTH_COOKIE_DOMAIN = "example.org";
  for (const origin of ["https://evilexample.org", "https://example.org.evil.com", "http://card.example.org", "https://card.example.org:8443", "https://card.example.org/", "https://evil.com#.example.org", "null", "", undefined]) assert.equal(config.isOwnOrigin(origin), false, String(origin));
});

test("without a cookie domain nothing is", () => {
  process.env.AUTH_COOKIE_DOMAIN = "";
  assert.equal(config.isOwnOrigin("https://example.org"), false);
});
