import assert from "node:assert/strict";
import test from "node:test";

import { STATSIG_SEED_BYTES, validStatsigID } from "./statsig.js";
import { createServer } from "./server.js";
import { createStore } from "./store.js";

test("POST /sign returns a 70-byte x-statsig-id", async () => {
  const store = createStore("/tmp/statsig-signer-test");
  const hex = "388bf10d70a3d70a3d70808cccccccccccd08cccccccccccd0d70a3d70a3d70800";
  const session = {
    currentHex: () => hex,
    status: async () => ({ hexReady: true }),
    enqueueRefresh: async () => {},
  };
  const server = createServer({ token: "" }, store, session);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const metaContent = Buffer.alloc(STATSIG_SEED_BYTES, 0x21).toString("base64").replace(/=+$/u, "");
  const response = await fetch(`http://127.0.0.1:${port}/sign`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      method: "POST",
      path: "/rest/app-chat/conversations/new",
      environment: { metaContent },
    }),
  });
  const body = await response.json();
  server.close();
  assert.equal(response.status, 200);
  assert.equal(validStatsigID(body["x-statsig-id"]), true);
});

test("POST /sign is 503 before HEX is captured", async () => {
  const store = createStore("/tmp/statsig-signer-test");
  const session = { currentHex: () => "", enqueueRefresh: async () => {} };
  const server = createServer({ token: "" }, store, session);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/sign`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      method: "POST",
      path: "/rest/app-chat/conversations/new",
      environment: { metaContent: Buffer.alloc(STATSIG_SEED_BYTES, 1).toString("base64") },
    }),
  });
  server.close();
  assert.equal(response.status, 503);
});

test('readiness follows HEX availability while liveness stays up', async (t) => {
  let hex = '';
  const server = createServer({ token: '' }, {}, { currentHex: () => hex });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  assert.equal((await fetch(`${base}/readyz`)).status, 503);
  hex = 'captured';
  assert.equal((await fetch(`${base}/readyz`)).status, 200);
});

test("Docker health distinguishes absent verification from failed refresh and signing readiness", async (t) => {
  const state = { browserReady: true, hexReady: false, verificationAbsent: true, lastError: "" };
  const server = createServer({}, {}, { status: async () => state, currentHex: () => "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const status = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}/${path}`)).status;
  assert.equal(await status("operationalz"), 200);
  assert.equal(await status("readyz"), 503);
  state.verificationAbsent = false;
  assert.equal(await status("operationalz"), 503);
  state.hexReady = true;
  assert.equal(await status("operationalz"), 200);
  state.lastError = "refresh failed";
  assert.equal(await status("operationalz"), 503);
});
