import assert from "node:assert/strict";
import { test } from "node:test";

import { rewriteLocation, rewriteSetCookie } from "../scripts/account-api-proxy.mjs";

test("cookies become host-only and keep matching under the proxy prefix", () => {
  assert.equal(
    rewriteSetCookie("__Secure-state=a; Path=/auth/discord; Domain=example.org; HttpOnly; Secure", false),
    "proxy-secure--state=a; Path=/account-api/auth/discord; HttpOnly",
  );
  assert.equal(rewriteSetCookie("__Secure-auth=a; Path=/; Secure", true), "__Secure-auth=a; Path=/; Secure");
});

test("redirects to the live site stay on this one, others are untouched", () => {
  const site = "https://home.example.org";
  assert.equal(rewriteLocation("https://home.example.org/cult?login=banned", site), "/cult?login=banned");
  assert.equal(rewriteLocation("https://discord.com/oauth2/authorize?x=1", site), "https://discord.com/oauth2/authorize?x=1");
  assert.equal(rewriteLocation("https://home.example.org.evil.test/a", site), "https://home.example.org.evil.test/a");
  assert.equal(rewriteLocation("/cult", site), "/cult");
});
