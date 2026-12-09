const MAX_NODES = 40;
const MAX_LINKS = 100;
const MAX_DEMANDS = 100;
const MAX_OUTAGES = 100;
const MAX_DEMAND_UNITS = 100_000;

export const NETWORK = Object.freeze({
  nodes: Object.freeze([
    { id: "core-north", type: "core", region: "north" },
    { id: "core-south", type: "core", region: "south" },
    { id: "metro-a", type: "metro", region: "north" },
    { id: "metro-b", type: "metro", region: "central" },
    { id: "metro-c", type: "metro", region: "south" },
    { id: "access-a", type: "access", region: "north" },
    { id: "access-b", type: "access", region: "central" },
    { id: "access-c", type: "access", region: "south" },
  ]),
  links: Object.freeze([
    { id: "core-north-metro-a", from: "core-north", to: "metro-a", capacity: 120 },
    { id: "core-north-metro-b", from: "core-north", to: "metro-b", capacity: 100 },
    { id: "core-south-metro-b", from: "core-south", to: "metro-b", capacity: 100 },
    { id: "core-south-metro-c", from: "core-south", to: "metro-c", capacity: 120 },
    { id: "metro-a-metro-b", from: "metro-a", to: "metro-b", capacity: 70 },
    { id: "metro-b-metro-c", from: "metro-b", to: "metro-c", capacity: 70 },
    { id: "metro-a-access-a", from: "metro-a", to: "access-a", capacity: 80 },
    { id: "metro-b-access-b", from: "metro-b", to: "access-b", capacity: 80 },
    { id: "metro-c-access-c", from: "metro-c", to: "access-c", capacity: 80 },
  ]),
  demands: Object.freeze([
    { id: "north-to-central", from: "access-a", to: "access-b", units: 36 },
    { id: "central-to-south", from: "access-b", to: "access-c", units: 42 },
    { id: "north-to-south", from: "access-a", to: "access-c", units: 28 },
    { id: "south-to-north", from: "access-c", to: "access-a", units: 24 },
  ]),
});

export const SCENARIOS = Object.freeze([
  { id: "baseline", description: "Normal operations with all network elements available.", outages: [], trafficMultipliers: {} },
  { id: "metro-link-outage", description: "Remove the metro A–B link and recalculate paths.", outages: ["metro-a-metro-b"], trafficMultipliers: {} },
  { id: "north-core-outage", description: "Take the northern core node out of service.", outages: ["core-north"], trafficMultipliers: {} },
  { id: "peak-demand", description: "Increase northbound and cross-region demand by 50%.", outages: [], trafficMultipliers: { "north-to-central": 1.5, "north-to-south": 1.5 } },
]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validateScenario(scenario) {
  assert(scenario && typeof scenario === "object" && !Array.isArray(scenario), "scenario must be an object");
  const outages = scenario.outages ?? [];
  const trafficMultipliers = scenario.trafficMultipliers ?? {};
  assert(Array.isArray(outages) && outages.length <= MAX_OUTAGES, `outages must be an array of at most ${MAX_OUTAGES} ids`);
  assert(new Set(outages).size === outages.length, "outages must not contain duplicate ids");
  const linkIds = new Set(NETWORK.links.map(({ id }) => id));
  const nodeIds = new Set(NETWORK.nodes.map(({ id }) => id));
  for (const id of outages) {
    assert(typeof id === "string" && (linkIds.has(id) || nodeIds.has(id)), `unknown outage id: ${id}`);
  }
  assert(trafficMultipliers && typeof trafficMultipliers === "object" && !Array.isArray(trafficMultipliers), "trafficMultipliers must be an object");
  const demandIds = new Set(NETWORK.demands.map(({ id }) => id));
  for (const [id, multiplier] of Object.entries(trafficMultipliers)) {
    assert(demandIds.has(id), `unknown demand id: ${id}`);
    assert(Number.isFinite(multiplier) && multiplier >= 0 && multiplier <= 5, `traffic multiplier for ${id} must be between 0 and 5`);
  }
  return { outages: [...outages].sort(), trafficMultipliers: { ...trafficMultipliers } };
}

function findRoute(from, to, nodes, links, disabledNodes, disabledLinks, loads) {
  if (disabledNodes.has(from) || disabledNodes.has(to)) return null;
  const distances = new Map([[from, 0]]);
  const previous = new Map();
  const remaining = new Set(nodes.map(({ id }) => id).filter((id) => !disabledNodes.has(id)));
  while (remaining.size) {
    const current = [...remaining].sort((a, b) => (distances.get(a) ?? Infinity) - (distances.get(b) ?? Infinity) || a.localeCompare(b))[0];
    if (!Number.isFinite(distances.get(current))) break;
    remaining.delete(current);
    if (current === to) break;
    const adjacent = links
      .filter((link) => !disabledLinks.has(link.id) && !disabledNodes.has(link.from) && !disabledNodes.has(link.to) && (link.from === current || link.to === current))
      .sort((a, b) => a.id.localeCompare(b.id));
    for (const link of adjacent) {
      const neighbor = link.from === current ? link.to : link.from;
      if (!remaining.has(neighbor)) continue;
      const cost = 1 + (loads.get(link.id) ?? 0) / link.capacity;
      const candidate = distances.get(current) + cost;
      if (candidate < (distances.get(neighbor) ?? Infinity)) {
        distances.set(neighbor, candidate);
        previous.set(neighbor, { node: current, link: link.id });
      }
    }
  }
  if (!previous.has(to)) return null;
  const path = [to];
  const routeLinks = [];
  let current = to;
  while (current !== from) {
    const step = previous.get(current);
    if (!step) return null;
    routeLinks.unshift(step.link);
    current = step.node;
    path.unshift(current);
  }
  return { nodes: path, links: routeLinks };
}

function runScenario(scenario) {
  const normalized = validateScenario(scenario);
  const nodeIds = new Set(NETWORK.nodes.map(({ id }) => id));
  const disabledNodes = new Set(normalized.outages.filter((id) => nodeIds.has(id)));
  const disabledLinks = new Set(normalized.outages.filter((id) => !nodeIds.has(id)));
  const loads = new Map(NETWORK.links.map(({ id }) => [id, 0]));
  const routes = NETWORK.demands.slice().sort((a, b) => a.id.localeCompare(b.id)).map((demand) => {
    const units = demand.units * (normalized.trafficMultipliers[demand.id] ?? 1);
    const route = findRoute(demand.from, demand.to, NETWORK.nodes, NETWORK.links, disabledNodes, disabledLinks, loads);
    if (route) for (const linkId of route.links) loads.set(linkId, loads.get(linkId) + units);
    return {
      id: demand.id,
      from: demand.from,
      to: demand.to,
      units,
      status: route ? "routed" : "blocked",
      path: route?.nodes ?? [],
      links: route?.links ?? [],
    };
  });
  const links = NETWORK.links.map((link) => {
    const available = !disabledLinks.has(link.id) && !disabledNodes.has(link.from) && !disabledNodes.has(link.to);
    const load = loads.get(link.id);
    return {
      ...link,
      status: available ? "up" : "down",
      load,
      utilizationPercent: available ? Math.round((load / link.capacity) * 10_000) / 100 : null,
    };
  });
  return {
    nodes: NETWORK.nodes.map((node) => ({ ...node, status: disabledNodes.has(node.id) ? "down" : "up" })),
    links,
    demands: routes,
    summary: {
      totalDemand: Math.round(routes.reduce((sum, route) => sum + route.units, 0) * 100) / 100,
      routedDemand: Math.round(routes.filter((route) => route.status === "routed").reduce((sum, route) => sum + route.units, 0) * 100) / 100,
      blockedDemand: Math.round(routes.filter((route) => route.status === "blocked").reduce((sum, route) => sum + route.units, 0) * 100) / 100,
      downNodes: disabledNodes.size,
      downLinks: links.filter((link) => link.status === "down").length,
      overloadedLinks: links.filter((link) => link.status === "up" && link.utilizationPercent > 100).map(({ id }) => id),
    },
  };
}

export function simulate(scenario = {}) {
  const normalized = validateScenario(scenario);
  const baseline = runScenario({});
  const result = runScenario(normalized);
  const baselineRoutes = new Map(baseline.demands.map(({ id, path }) => [id, path.join("→")]));
  return {
    scenario: { ...normalized },
    ...result,
    routingChanges: result.demands
      .filter(({ id, path }) => (baselineRoutes.get(id) ?? "") !== path.join("→"))
      .map(({ id, path, status }) => ({ demandId: id, status, path })),
  };
}

export function getScenario(id) {
  return SCENARIOS.find((scenario) => scenario.id === id);
}

export const limits = Object.freeze({ nodes: MAX_NODES, links: MAX_LINKS, demands: MAX_DEMANDS, outages: MAX_OUTAGES, demandUnits: MAX_DEMAND_UNITS });
