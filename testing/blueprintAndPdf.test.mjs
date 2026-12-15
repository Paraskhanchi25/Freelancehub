import fs from "node:fs";
import path from "node:path";
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  ROOT_DIR,
  installMockTestEnv,
  createViteLoader,
  createAppTestStore,
} from "./helpers/testEnv.mjs";

const CLEAN_AUTH_STATE = {
  user: null,
  users: [],
  loading: false,
  usersStatus: "idle",
  error: null,
};

describe("AI Blueprint Studio Slice, Service & PDF Export", () => {
  let env;
  let viteServer;

  before(async () => {
    env = installMockTestEnv();
    viteServer = await createViteLoader();
  });

  beforeEach(() => {
    env.reset();
  });

  after(async () => {
    await viteServer?.close();
    env?.restore();
  });

  it("verifies .env.example exists and .env is excluded from git via .gitignore", () => {
    assert.equal(fs.existsSync(path.join(ROOT_DIR, ".env.example")), true);
    const gitignore = fs.readFileSync(path.join(ROOT_DIR, ".gitignore"), "utf-8");
    assert.match(gitignore, /^\.env$/m);
    assert.match(gitignore, /^node_modules\/?$/m);
  });

  it("generates a structured system architecture blueprint from a custom idea via Redux", async () => {
    const { store, blueprintMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    // Switch away from default tab first to verify generation resets activeTab to architecture
    store.dispatch(blueprintMod.setActiveBlueprintTab("roadmap"));
    assert.equal(blueprintMod.selectBlueprintActiveTab(store.getState()), "roadmap");

    const blueprint = await store
      .dispatch(
        blueprintMod.generateBlueprint({
          title: "Real-Time Marketplace Escrow",
          category: "FinTech",
          description: "Escrow milestone payments, KYC checks, and audit logs.",
          platform: "Full-Stack Web",
          architectureStyle: "Modular Decoupled Tier Architecture",
          budget: "65,000",
        })
      )
      .unwrap();

    assert.equal(blueprint.title, "Real-Time Marketplace Escrow");
    assert.equal(blueprint.category, "FinTech");
    assert.ok(blueprint.techStack && Object.keys(blueprint.techStack).length >= 4);
    assert.ok((blueprint.systemArchitecture?.tiers?.length || 0) >= 3);
    assert.ok((blueprint.userFlow?.length || 0) >= 3);
    assert.ok((blueprint.dataFlow?.length || 0) >= 2);
    assert.ok((blueprint.directoryStructure?.length || 0) >= 5);
    assert.ok((blueprint.databaseSchema?.length || 0) >= 2);
    assert.ok((blueprint.apiEndpoints?.length || 0) >= 3);
    assert.ok((blueprint.milestones?.length || 0) >= 2);
    assert.ok((blueprint.teamRecommendations?.length || 0) >= 2);

    assert.equal(blueprintMod.selectBlueprint(store.getState())?.title, blueprint.title);
    assert.equal(blueprintMod.selectBlueprintLoading(store.getState()), false);
    assert.equal(blueprintMod.selectBlueprintActiveTab(store.getState()), "architecture");

    // Export blueprint to PDF cleanly in test environment
    const { pdfExportService } = await viteServer.ssrLoadModule("/src/services/pdfExportService.js");
    const filename = pdfExportService.exportBlueprintToPdf(blueprint);
    assert.equal(filename, "real-time-marketplace-escrow-blueprint.pdf");

    store.dispatch(blueprintMod.clearBlueprint());
    assert.equal(blueprintMod.selectBlueprint(store.getState()), null);
  });

  it("generates a blueprint directly from an existing marketplace job object", async () => {
    const { store, blueprintMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const jobBlueprint = await store
      .dispatch(
        blueprintMod.generateBlueprintFromJob({
          id: "job-test-42",
          title: "Cloud Native Analytics Portal",
          category: "Cloud Architecture & DevOps",
          description: "Real-time metrics streaming and role-based dashboard analytics.",
          skills: ["React", "Node.js", "PostgreSQL", "Docker"],
          budget: "90,000",
        })
      )
      .unwrap();

    assert.equal(jobBlueprint.title, "Cloud Native Analytics Portal");
    assert.ok(jobBlueprint.estimatedDuration);
    assert.equal(
      blueprintMod.selectBlueprint(store.getState())?.title,
      "Cloud Native Analytics Portal"
    );
  });

  it("verifies valid Gemini API key, rejects failing key, and clears local custom API key", async () => {
    const { store, blueprintMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const baseFetch = globalThis.fetch;

    try {
      // 1. Failing Gemini key verification -> rejected & keyTesting reset to false
      globalThis.fetch = async (input, init) => {
        const rawUrl = typeof input === "string" ? input : input?.url || "";
        if (rawUrl.includes("generativelanguage.googleapis.com")) {
          return new Response(JSON.stringify({ error: { message: "API key invalid" } }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        return baseFetch(input, init);
      };

      await assert.rejects(
        store.dispatch(blueprintMod.verifyAndSaveGeminiKey("bad-key-123")).unwrap()
      );
      assert.equal(blueprintMod.selectBlueprintKeyTesting(store.getState()), false);
      assert.equal(globalThis.localStorage.getItem("freelancehub_gemini_api_key"), null);

      // 2. Valid Gemini key verification -> saves key locally and updates Redux keyStatus
      globalThis.fetch = async (input, init) => {
        const rawUrl = typeof input === "string" ? input : input?.url || "";
        if (rawUrl.includes("generativelanguage.googleapis.com")) {
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: "OK" }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return baseFetch(input, init);
      };

      const status = await store
        .dispatch(blueprintMod.verifyAndSaveGeminiKey("valid-demo-key"))
        .unwrap();
      assert.deepEqual(status, { hasKey: true, source: "local" });
      assert.equal(
        globalThis.localStorage.getItem("freelancehub_gemini_api_key"),
        "valid-demo-key"
      );
      assert.deepEqual(blueprintMod.selectBlueprintKeyStatus(store.getState()), {
        hasKey: true,
        source: "local",
      });

      // 3. Clearing removes custom key from localStorage
      store.dispatch(blueprintMod.clearGeminiKey());
      assert.equal(globalThis.localStorage.getItem("freelancehub_gemini_api_key"), null);
    } finally {
      globalThis.fetch = baseFetch;
    }
  });
});
