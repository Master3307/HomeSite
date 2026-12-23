import assert from "node:assert/strict";
import { test } from "node:test";

import { currentAddress } from "../server/services/discord-profile/routes/live-user-ui.js";

const at = (hostname, gateway = "https://api.example.org") => currentAddress(hostname, "/123-ui", `${gateway}/profile`, gateway);

test("the old address of a profile page leads to the one it can log in from", () => {
  assert.equal(at("discord-api.example.org"), "https://api.example.org/profile/123-ui");
});

test("no redirect on the right address, on localhost or without a gateway", () => {
  assert.equal(at("api.example.org"), null);
  assert.equal(at("127.0.0.1"), null);
  assert.equal(at("localhost"), null);
  assert.equal(at("discord-api.example.org", ""), null);
});
