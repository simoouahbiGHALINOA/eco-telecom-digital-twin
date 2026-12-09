import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { getScenario, SCENARIOS, simulate } from "./twin.mjs";

const port = Number(process.env.PORT ?? 4173);
const MAX_BODY_BYTES = 16 * 1024;

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw Object.assign(new Error("request body is too large"), { statusCode: 413 });
  }
  try {
    return JSON.parse(body);
  } catch {
    throw Object.assign(new Error("request body must be valid JSON"), { statusCode: 400 });
  }
}

export function createApp() {
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (request.method === "GET" && url.pathname === "/health") {
        return send(response, 200, { status: "ok", service: "eco-telecom-digital-twin" });
      }
      if (request.method === "GET" && url.pathname === "/api/network") {
        return send(response, 200, simulate());
      }
      if (request.method === "GET" && url.pathname === "/api/scenarios") {
        return send(response, 200, { scenarios: SCENARIOS });
      }
      if (request.method === "GET" && url.pathname.startsWith("/api/scenarios/")) {
        const id = decodeURIComponent(url.pathname.slice("/api/scenarios/".length));
        const scenario = getScenario(id);
        if (!scenario) return send(response, 404, { error: "scenario not found" });
        return send(response, 200, simulate(scenario));
      }
      if (request.method === "POST" && url.pathname === "/api/simulate") {
        const scenario = await readJson(request);
        return send(response, 200, simulate(scenario));
      }
      return send(response, 404, { error: "not found" });
    } catch (error) {
      return send(response, error.statusCode ?? 400, { error: error instanceof Error ? error.message : "invalid request" });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(port, "127.0.0.1", () => console.log(`eco-telecom-digital-twin listening on http://127.0.0.1:${port}`));
}
