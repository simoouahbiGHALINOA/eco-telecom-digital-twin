import test from "node:test";
import assert from "node:assert/strict";
import { NETWORK, SCENARIOS, simulate } from "../src/twin.mjs";

test("baseline is deterministic and reports a connected, utilized network", () => {
  const first = simulate();
  assert.deepEqual(first, simulate());
  assert.equal(first.nodes.length, 8);
  assert.equal(first.links.length, 9);
  assert.equal(first.demands.length, 4);
  assert.equal(first.summary.routedDemand, first.summary.totalDemand);
  assert.ok(first.links.some((link) => link.utilizationPercent > 0));
});

test("a link outage reroutes affected traffic and marks the link down", () => {
  const result = simulate({ outages: ["metro-a-metro-b"] });
  assert.equal(result.links.find((link) => link.id === "metro-a-metro-b").status, "down");
  assert.ok(result.routingChanges.some(({ demandId }) => demandId === "north-to-central"));
  assert.equal(result.summary.blockedDemand, 0);
});

test("a node outage disables adjacent links and traffic can be blocked", () => {
  const result = simulate({ outages: ["metro-b", "metro-c"] });
  assert.equal(result.nodes.find((node) => node.id === "metro-b").status, "down");
  assert.ok(result.links.filter((link) => link.from === "metro-b" || link.to === "metro-b").every((link) => link.status === "down"));
  assert.ok(result.summary.blockedDemand > 0);
});

test("traffic multipliers change demand and utilization deterministically", () => {
  const normal = simulate();
  const peak = simulate(SCENARIOS.find(({ id }) => id === "peak-demand"));
  assert.equal(peak.demands.find(({ id }) => id === "north-to-central").units, 54);
  assert.ok(peak.summary.totalDemand > normal.summary.totalDemand);
  assert.ok(peak.links.some((link) => link.load > normal.links.find(({ id }) => id === link.id).load));
});

test("scenario inputs reject unknown topology ids and out-of-range multipliers", () => {
  assert.throws(() => simulate({ outages: ["made-up-link"] }), /unknown outage id/);
  assert.throws(() => simulate({ trafficMultipliers: { "north-to-central": 5.1 } }), /between 0 and 5/);
  assert.throws(() => simulate({ outages: ["metro-a", "metro-a"] }), /duplicate ids/);
  assert.throws(() => simulate({ outages: "metro-a" }), /must be an array/);
});

test("the simulation only exposes the bounded, fixed network topology", () => {
  const state = simulate();
  assert.deepEqual(state.nodes.map(({ id }) => id), NETWORK.nodes.map(({ id }) => id));
  assert.deepEqual(state.links.map(({ id }) => id), NETWORK.links.map(({ id }) => id));
});
