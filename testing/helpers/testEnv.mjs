import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, "..", "..");

const RESOURCES = ["users", "jobs", "proposals", "freelancers"];

/**
 * In-memory Web Storage implementation compatible with localStorage/sessionStorage.
 */
export function createStorageMock() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      const k = String(key);
      return store.has(k) ? store.get(k) : null;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key) {
      store.delete(String(key));
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
  };
}

/**
 * Loads deep-cloned seed data from the repository's data/*.json files.
 */
export function loadSeedData() {
  const result = {};
  for (const resource of RESOURCES) {
    const filePath = path.join(ROOT_DIR, "data", `${resource}.json`);
    const raw = fs.readFileSync(filePath, "utf-8");
    result[resource] = JSON.parse(raw || "[]");
  }
  return result;
}

/**
 * Installs isolated in-memory localStorage, sessionStorage, and /api/* fetch mocks.
 * Does NOT touch data/*.json on disk.
 */
export function installMockTestEnv() {
  const seed = loadSeedData();
  const prevFetch = globalThis.fetch;
  const prevLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const prevSessionStorageDesc = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");

  let db = structuredClone(seed);
  let requestLog = [];
  const localStorageMock = createStorageMock();
  const sessionStorageMock = createStorageMock();

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: localStorageMock,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    writable: true,
    value: sessionStorageMock,
  });

  const jsonResponse = (status, data) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "Content-Type": "application/json" }),
    async json() {
      return structuredClone(data);
    },
    async text() {
      return JSON.stringify(data);
    },
  });

  globalThis.fetch = async (input, init = {}) => {
    const rawUrl = typeof input === "string" ? input : input?.url || "";
    const parsed = new URL(rawUrl, "http://localhost");
    const method = (init.method || "GET").toUpperCase();
    const body = init.body ? JSON.parse(init.body) : {};

    requestLog.push({ method, pathname: parsed.pathname, body: structuredClone(body) });

    const match = parsed.pathname.match(/^\/api\/(jobs|freelancers|proposals|users)(?:\/([^/]+))?$/);
    if (!match) {
      return jsonResponse(404, { error: `Unmocked endpoint: ${parsed.pathname}` });
    }

    const resource = match[1];
    const id = match[2];
    const list = db[resource];

    if (method === "GET" && !id) {
      return jsonResponse(200, list);
    }

    if (method === "GET" && id) {
      const found = list.find((item) => String(item.id) === String(id));
      if (!found) {
        return jsonResponse(404, { error: `${resource} item not found` });
      }
      return jsonResponse(200, found);
    }

    if (method === "POST" && !id) {
      const created = {
        id:
          body.id ||
          (resource === "proposals" ? `prop-${Date.now()}` : Date.now().toString()),
        ...body,
        createdAt: body.createdAt || new Date().toISOString(),
      };
      list.unshift(created);
      return jsonResponse(201, created);
    }

    if (method === "PUT" && id) {
      const idx = list.findIndex((item) => String(item.id) === String(id));
      if (idx === -1) {
        return jsonResponse(404, { error: `${resource} item not found` });
      }
      const updated = {
        ...list[idx],
        ...body,
        id: list[idx].id,
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      return jsonResponse(200, updated);
    }

    if (method === "DELETE" && id) {
      const idx = list.findIndex((item) => String(item.id) === String(id));
      if (idx === -1) {
        return jsonResponse(404, { error: `${resource} item not found` });
      }
      const [deletedItem] = list.splice(idx, 1);
      return jsonResponse(200, { success: true, deletedItem });
    }

    return jsonResponse(405, { error: "Method not allowed" });
  };

  return {
    reset() {
      db = structuredClone(loadSeedData());
      requestLog = [];
      localStorageMock.clear();
      sessionStorageMock.clear();
    },
    getDb() {
      return db;
    },
    getRequests() {
      return requestLog;
    },
    restore() {
      globalThis.fetch = prevFetch;
      if (prevLocalStorageDesc) {
        Object.defineProperty(globalThis, "localStorage", prevLocalStorageDesc);
      } else {
        delete globalThis.localStorage;
      }
      if (prevSessionStorageDesc) {
        Object.defineProperty(globalThis, "sessionStorage", prevSessionStorageDesc);
      } else {
        delete globalThis.sessionStorage;
      }
    },
  };
}

/**
 * Creates a Vite server in middleware mode to load src modules with full ESM/JSX/JSON resolution.
 */
export async function createViteLoader() {
  return createServer({
    root: ROOT_DIR,
    server: { middlewareMode: true },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    logLevel: "silent",
  });
}

/**
 * Loads Redux toolkit configureStore and all 5 app slices from a Vite loader.
 */
export async function createAppTestStore(viteServer, preloadedState) {
  const [
    rtkMod,
    authMod,
    jobsMod,
    proposalsMod,
    talentMod,
    blueprintMod,
  ] = await Promise.all([
    viteServer.ssrLoadModule("@reduxjs/toolkit"),
    viteServer.ssrLoadModule("/src/store/slices/authSlice.js"),
    viteServer.ssrLoadModule("/src/store/slices/jobsSlice.js"),
    viteServer.ssrLoadModule("/src/store/slices/proposalsSlice.js"),
    viteServer.ssrLoadModule("/src/store/slices/talentSlice.js"),
    viteServer.ssrLoadModule("/src/store/slices/blueprintSlice.js"),
  ]);

  const store = rtkMod.configureStore({
    reducer: {
      auth: authMod.default,
      jobs: jobsMod.default,
      proposals: proposalsMod.default,
      talent: talentMod.default,
      blueprint: blueprintMod.default,
    },
    preloadedState,
  });

  return {
    store,
    authMod,
    jobsMod,
    proposalsMod,
    talentMod,
    blueprintMod,
  };
}

/**
 * Captures and restores data/*.json and src/data/*.json around live server tests.
 */
export function captureDataSnapshot() {
  const dirs = [
    path.join(ROOT_DIR, "data"),
    path.join(ROOT_DIR, "src", "data"),
  ];
  const entries = [];
  for (const dir of dirs) {
    for (const resource of RESOURCES) {
      const filePath = path.join(dir, `${resource}.json`);
      const existed = fs.existsSync(filePath);
      const content = existed ? fs.readFileSync(filePath, "utf-8") : null;
      entries.push({ filePath, existed, content });
    }
  }
  return () => {
    for (const entry of entries) {
      if (entry.existed) {
        fs.writeFileSync(entry.filePath, entry.content, "utf-8");
      } else if (fs.existsSync(entry.filePath)) {
        fs.unlinkSync(entry.filePath);
      }
    }
  };
}
