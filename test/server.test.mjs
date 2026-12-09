import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/server.mjs";

test("HTTP API exposes topology, scenarios, deterministic simulation and validation", async (t) => {
  const server = createApp();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, "ok");

  const topology = await fetch(`${baseUrl}/api/network`);
  assert.equal(topology.status, 200);
  assert.equal((await topology.json()).nodes.length, 8);

  const scenarios = await fetch(`${baseUrl}/api/scenarios`);
  assert.equal((await scenarios.json()).scenarios.length, 4);

  const outage = await fetch(`${baseUrl}/api/simulate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ outages: ["metro-a-metro-b"] }),
  });
  const result = await outage.json();
  assert.equal(outage.status, 200);
  assert.ok(result.routingChanges.length > 0);

  const invalid = await fetch(`${baseUrl}/api/simulate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ outages: ["not-real"] }),
  });
  assert.equal(invalid.status, 400);
});
