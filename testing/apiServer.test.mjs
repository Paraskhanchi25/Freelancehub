import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { spawn } from "node:child_process";
import path from "node:path";
import { ROOT_DIR, captureDataSnapshot } from "./helpers/testEnv.mjs";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForServer(baseUrl, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/jobs`);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for API server at ${baseUrl}`);
}

describe("JSON CRUD API Server (server.js)", () => {
  let port;
  let baseUrl;
  let serverProc;
  let restoreSnapshot;

  before(async () => {
    restoreSnapshot = captureDataSnapshot();
    port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;

    serverProc = spawn(process.execPath, [path.join(ROOT_DIR, "server.js")], {
      cwd: ROOT_DIR,
      env: { ...process.env, PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    });

    await waitForServer(baseUrl);
  });

  after(async () => {
    try {
      if (serverProc && !serverProc.killed) {
        serverProc.kill();
        await new Promise((resolve) => {
          serverProc.once("exit", resolve);
          setTimeout(resolve, 1000);
        });
      }
    } finally {
      restoreSnapshot?.();
    }
  });

  it("serves GET collections for jobs, freelancers, proposals, and users", async () => {
    for (const resource of ["jobs", "freelancers", "proposals", "users"]) {
      const res = await fetch(`${baseUrl}/api/${resource}`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data), `Expected array from /api/${resource}`);
    }
  });

  it("handles CORS OPTIONS preflight and returns 404 for unknown routes", async () => {
    const preflight = await fetch(`${baseUrl}/api/jobs`, { method: "OPTIONS" });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "*");

    const missingApi = await fetch(`${baseUrl}/api/unknown-resource`);
    assert.equal(missingApi.status, 404);

    const nonApi = await fetch(`${baseUrl}/healthcheck`);
    assert.equal(nonApi.status, 404);
  });

  it("performs full POST -> GET -> PUT -> DELETE lifecycle on /api/jobs", async () => {
    const createRes = await fetch(`${baseUrl}/api/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Ephemeral API Integration Job",
        category: "Testing",
        description: "Verify JSON CRUD server roundtrip",
        budget: "12,000",
        status: "Active",
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.id);
    assert.equal(created.title, "Ephemeral API Integration Job");

    const getRes = await fetch(`${baseUrl}/api/jobs/${created.id}`);
    assert.equal(getRes.status, 200);
    const fetched = await getRes.json();
    assert.equal(fetched.id, created.id);

    const putRes = await fetch(`${baseUrl}/api/jobs/${created.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Closed", budget: "15,000" }),
    });
    assert.equal(putRes.status, 200);
    const updated = await putRes.json();
    assert.equal(updated.status, "Closed");
    assert.equal(updated.budget, "15,000");

    const delRes = await fetch(`${baseUrl}/api/jobs/${created.id}`, {
      method: "DELETE",
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.success, true);

    const afterDel = await fetch(`${baseUrl}/api/jobs/${created.id}`);
    assert.equal(afterDel.status, 404);
  });
});
