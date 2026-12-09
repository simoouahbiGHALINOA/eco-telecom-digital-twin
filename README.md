# ECO Telecom Digital Twin

A bounded, deterministic JavaScript model of a small telecom network. It simulates node and link availability, demand, link utilization, shortest-path routing changes, and outage/peak-traffic scenarios without external services or runtime dependencies.

## Run locally

Requires Node.js 20 or newer.

```powershell
npm ci
npm run lint
npm test
npm run build
npm start
```

The HTTP server listens on `http://127.0.0.1:4173` by default; set `PORT` to change it.

## API

- `GET /health` — service health
- `GET /api/network` — current deterministic baseline twin state
- `GET /api/scenarios` — built-in scenario definitions
- `GET /api/scenarios/{id}` — evaluate a built-in scenario
- `POST /api/simulate` — evaluate a scenario supplied as JSON

Example outage request:

```powershell
curl.exe -X POST -H "Content-Type: application/json" -d "{\"outages\":[\"metro-a-metro-b\"]}" http://127.0.0.1:4173/api/simulate
```

Scenario requests accept `outages` (known node or link IDs) and `trafficMultipliers` (known demand IDs mapped to values from 0 through 5). Responses include the network state, routed or blocked demands, path changes relative to baseline, per-link load and utilization, and summary totals. The supplied topology and all requests are bounded; request bodies are limited to 16 KiB. See [architecture](docs/architecture.md) and the [project page](docs/index.html).

## Scope

This is an executable simulation of a fixed example topology, not a live network controller. It does not collect operator telemetry, provision equipment, persist scenario state, or make changes to real infrastructure.
