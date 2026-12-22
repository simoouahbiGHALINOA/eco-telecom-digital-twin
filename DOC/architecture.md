# Architecture

## Model

`src/twin.mjs` contains a fixed topology of eight nodes, nine bidirectional links, and four traffic demands. `simulate()` validates bounded scenario overrides, then builds a fresh result without mutating the topology. There is no random input, clock dependency, network call, or persistence, so identical inputs produce identical output.

For each demand in stable ID order, the model finds a least-cost available path. Link cost is `1 + current assigned load / capacity`, so already-used links become less attractive while the model remains reproducible. Routed demand contributes to each path link's load; utilization is load divided by capacity. Routes that cannot connect because of node/link outages are reported as blocked. Utilization can exceed 100% to make oversubscription explicit; this model does not silently drop or throttle demand.

The result reports per-node and per-link state, route paths, traffic quantities, utilization, blocked/routed demand, overloaded links, and path changes against the no-outage baseline.

## HTTP interface

`src/server.mjs` is a small Node.js HTTP adapter over the pure simulation module. It exposes read-only baseline and built-in scenario endpoints plus a `POST /api/simulate` endpoint. Request bodies are capped at 16 KiB; unknown topology and demand IDs and multipliers outside 0–5 are rejected.

## Limits and extension points

The model deliberately uses a fixed demonstration topology and demand set to keep runtime and output bounded. Additions should preserve deterministic ordering and pure simulation behavior. It is not connected to carrier inventory, telemetry, routing protocols, or production control planes.

## Validation

`npm run lint`, `npm test`, and `npm run build` use Node.js directly. The tests cover deterministic baseline output, link and node failures, rerouting and blocked traffic, demand scaling, input bounds, and HTTP behavior.
