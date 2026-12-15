import React from "react";
import { renderToString } from "react-dom/server";
import { Provider } from "react-redux";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  installMockTestEnv,
  createViteLoader,
  createAppTestStore,
  loadSeedData,
} from "./helpers/testEnv.mjs";

const CLEAN_AUTH_STATE = {
  user: null,
  users: [],
  loading: false,
  usersStatus: "idle",
  error: null,
};

function renderWithProviders(element, store, initialEntries = ["/"]) {
  return renderToString(
    React.createElement(
      Provider,
      { store },
      React.createElement(MemoryRouter, { initialEntries }, element)
    )
  );
}

describe("React Components, Navbar & ProtectedRoute SSR Verification", () => {
  let env;
  let viteServer;
  let seed;

  before(async () => {
    seed = loadSeedData();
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

  it("renders Home page with FreelanceHub branding and zero DevLance leaks", async () => {
    const { store } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });
    const { default: Home } = await viteServer.ssrLoadModule("/src/pages/static/Home/Home.jsx");

    const html = renderWithProviders(React.createElement(Home), store, ["/"]);
    assert.ok(html.includes("FreelanceHub"));
    assert.equal(html.toLowerCase().includes("devlance"), false);
  });

  it("renders Navbar differently for guest, client, freelancer, and admin roles", async () => {
    const { default: Navbar } = await viteServer.ssrLoadModule(
      "/src/components/common/Navbar/Navbar.jsx"
    );

    const guestCtx = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });
    const guestHtml = renderWithProviders(React.createElement(Navbar), guestCtx.store);
    assert.ok(guestHtml.includes("Log In"));
    assert.ok(guestHtml.includes("Sign Up"));

    const clientCtx = await createAppTestStore(viteServer, {
      auth: {
        ...CLEAN_AUTH_STATE,
        user: { id: "usr-1", name: "Himakshi", email: "himakshi@example.com", role: "client" },
      },
    });
    const clientHtml = renderWithProviders(React.createElement(Navbar), clientCtx.store);
    assert.ok(clientHtml.includes("/client-dashboard"));

    const freelancerCtx = await createAppTestStore(viteServer, {
      auth: {
        ...CLEAN_AUTH_STATE,
        user: { id: "usr-2", name: "Dev One", email: "dev@example.com", role: "freelancer" },
      },
    });
    const freelancerHtml = renderWithProviders(
      React.createElement(Navbar),
      freelancerCtx.store
    );
    assert.ok(freelancerHtml.includes("/freelancer-dashboard"));

    const adminCtx = await createAppTestStore(viteServer, {
      auth: {
        ...CLEAN_AUTH_STATE,
        user: { id: "usr-admin", name: "Admin User", email: "admin@freelancehub.com", role: "admin" },
      },
    });
    const adminHtml = renderWithProviders(React.createElement(Navbar), adminCtx.store);
    assert.ok(adminHtml.includes("/admin-dashboard"));
  });

  it("enforces ProtectedRoute redirects for unauthenticated and mismatched-role users", async () => {
    const { default: ProtectedRoute } = await viteServer.ssrLoadModule(
      "/src/components/common/ProtectedRoute/ProtectedRoute.jsx"
    );

    const routesElement = React.createElement(
      Routes,
      null,
      React.createElement(Route, {
        path: "/login",
        element: React.createElement("div", null, "ROUTE_LOGIN"),
      }),
      React.createElement(Route, {
        path: "/client-dashboard",
        element: React.createElement(
          ProtectedRoute,
          { requiredRole: "client" },
          React.createElement("div", null, "ROUTE_CLIENT_DASH")
        ),
      }),
      React.createElement(Route, {
        path: "/freelancer-dashboard",
        element: React.createElement(
          ProtectedRoute,
          { requiredRole: "freelancer" },
          React.createElement("div", null, "ROUTE_FREELANCER_DASH")
        ),
      }),
      React.createElement(Route, {
        path: "/admin-dashboard",
        element: React.createElement(
          ProtectedRoute,
          { requiredRole: "admin" },
          React.createElement("div", null, "ROUTE_ADMIN_DASH")
        ),
      })
    );

    // Guest visiting protected client route -> <Navigate to="/login" /> (renders empty in SSR, blocks protected content)
    const guestCtx = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });
    const guestRedirect = renderWithProviders(routesElement, guestCtx.store, [
      "/client-dashboard",
    ]);
    assert.equal(guestRedirect.includes("ROUTE_CLIENT_DASH"), false);
    assert.equal(guestRedirect, "");

    // Freelancer visiting client dashboard -> <Navigate to="/freelancer-dashboard" /> (blocks client content)
    const freelancerCtx = await createAppTestStore(viteServer, {
      auth: {
        ...CLEAN_AUTH_STATE,
        user: { id: "usr-f", name: "Freelancer", role: "freelancer" },
      },
    });
    const mismatchRedirect = renderWithProviders(routesElement, freelancerCtx.store, [
      "/client-dashboard",
    ]);
    assert.equal(mismatchRedirect.includes("ROUTE_CLIENT_DASH"), false);
    assert.equal(mismatchRedirect, "");

    // Client visiting client dashboard -> allowed
    const clientCtx = await createAppTestStore(viteServer, {
      auth: {
        ...CLEAN_AUTH_STATE,
        user: { id: "usr-c", name: "Client", role: "client" },
      },
    });
    const clientAllowed = renderWithProviders(routesElement, clientCtx.store, [
      "/client-dashboard",
    ]);
    assert.ok(clientAllowed.includes("ROUTE_CLIENT_DASH"));

    // Admin visiting admin dashboard -> allowed
    const adminCtx = await createAppTestStore(viteServer, {
      auth: {
        ...CLEAN_AUTH_STATE,
        user: { id: "usr-admin", name: "Admin", role: "admin" },
      },
    });
    const adminAllowed = renderWithProviders(routesElement, adminCtx.store, [
      "/admin-dashboard",
    ]);
    assert.ok(adminAllowed.includes("ROUTE_ADMIN_DASH"));
  });

  it("renders FindWork, FindTalent, JobDetails, Profile, AIBlueprintStudio, static pages, and dashboards cleanly", async () => {
    const firstJob = seed.jobs[0];
    const firstTalent = seed.freelancers[0];
    const clientUser = seed.users.find((u) => u.role === "client");
    const adminUser = seed.users.find((u) => u.role === "admin");

    const [
      { default: FindWork },
      { default: FindTalent },
      { default: JobDetails },
      { default: Profile },
      { default: AIBlueprintStudio },
      { default: AboutUs },
      { default: HelpCenter },
      { default: HourlyCalculator },
      { default: Login },
      { default: Signup },
      { default: ClientDashboard },
      { default: FreelancerDashboard },
      { default: AdminDashboard },
    ] = await Promise.all([
      viteServer.ssrLoadModule("/src/pages/jobs/FindWork/FindWork.jsx"),
      viteServer.ssrLoadModule("/src/pages/talent/FindTalent/FindTalent.jsx"),
      viteServer.ssrLoadModule("/src/pages/jobs/JobDetails/JobDetails.jsx"),
      viteServer.ssrLoadModule("/src/pages/talent/Profile/Profile.jsx"),
      viteServer.ssrLoadModule("/src/pages/ai/AIBlueprintStudio/AIBlueprintStudio.jsx"),
      viteServer.ssrLoadModule("/src/pages/static/AboutUs/AboutUs.jsx"),
      viteServer.ssrLoadModule("/src/pages/static/HelpCenter/HelpCenter.jsx"),
      viteServer.ssrLoadModule("/src/pages/static/HourlyCalculator/HourlyCalculator.jsx"),
      viteServer.ssrLoadModule("/src/pages/auth/Login/Login.jsx"),
      viteServer.ssrLoadModule("/src/pages/auth/Signup/Signup.jsx"),
      viteServer.ssrLoadModule("/src/pages/dashboard/ClientDashboard/ClientDashboard.jsx"),
      viteServer.ssrLoadModule(
        "/src/pages/dashboard/FreelancerDashboard/FreelancerDashboard.jsx"
      ),
      viteServer.ssrLoadModule("/src/pages/dashboard/AdminDashboard/AdminDashboard.jsx"),
    ]);

    const populatedCtx = await createAppTestStore(viteServer, {
      auth: {
        user: clientUser,
        users: seed.users,
        loading: false,
        usersStatus: "succeeded",
        error: null,
      },
      jobs: {
        items: seed.jobs,
        selectedJob: firstJob,
        status: "succeeded",
        detailStatus: "succeeded",
        error: null,
      },
      proposals: {
        items: seed.proposals,
        status: "succeeded",
        error: null,
      },
      talent: {
        items: seed.freelancers,
        selectedTalent: firstTalent,
        status: "succeeded",
        detailStatus: "succeeded",
        error: null,
      },
    });

    const findWorkHtml = renderWithProviders(
      React.createElement(FindWork),
      populatedCtx.store,
      ["/find-work"]
    );
    assert.ok(findWorkHtml.includes(firstJob.title));

    const findTalentHtml = renderWithProviders(
      React.createElement(FindTalent),
      populatedCtx.store,
      ["/find-talent"]
    );
    assert.ok(findTalentHtml.includes(firstTalent.name));

    const jobDetailsHtml = renderWithProviders(
      React.createElement(
        Routes,
        null,
        React.createElement(Route, {
          path: "/job-details/:id",
          element: React.createElement(JobDetails),
        })
      ),
      populatedCtx.store,
      [`/job-details/${firstJob.id}`]
    );
    assert.ok(jobDetailsHtml.includes(firstJob.title));

    const profileHtml = renderWithProviders(
      React.createElement(
        Routes,
        null,
        React.createElement(Route, {
          path: "/profile/:id",
          element: React.createElement(Profile),
        })
      ),
      populatedCtx.store,
      [`/profile/${firstTalent.id}`]
    );
    assert.ok(profileHtml.includes(firstTalent.name));

    const studioHtml = renderWithProviders(
      React.createElement(AIBlueprintStudio),
      populatedCtx.store,
      ["/blueprint"]
    );
    assert.ok(studioHtml.includes("Blueprint"));

    const clientDashHtml = renderWithProviders(
      React.createElement(ClientDashboard),
      populatedCtx.store,
      ["/client-dashboard"]
    );
    assert.ok(clientDashHtml.includes(clientUser.name));

    for (const [Comp, route] of [
      [AboutUs, "/about"],
      [HelpCenter, "/help"],
      [HourlyCalculator, "/calculator"],
      [Login, "/login"],
      [Signup, "/signup"],
    ]) {
      const html = renderWithProviders(React.createElement(Comp), populatedCtx.store, [route]);
      assert.ok(html.length > 500);
    }

    const freelancerCtx = await createAppTestStore(viteServer, {
      auth: {
        user: { id: "usr-free", name: "Freelancer Tester", email: "f@test.com", role: "freelancer" },
        users: [],
        loading: false,
        usersStatus: "idle",
        error: null,
      },
      proposals: { items: seed.proposals, status: "succeeded", error: null },
    });
    const freelancerDashHtml = renderWithProviders(
      React.createElement(FreelancerDashboard),
      freelancerCtx.store,
      ["/freelancer-dashboard"]
    );
    assert.ok(freelancerDashHtml.includes("Freelancer Tester"));

    const adminCtx = await createAppTestStore(viteServer, {
      auth: {
        user: adminUser,
        users: seed.users,
        loading: false,
        usersStatus: "succeeded",
        error: null,
      },
      jobs: { items: seed.jobs, selectedJob: null, status: "succeeded", detailStatus: "idle", error: null },
      proposals: { items: seed.proposals, status: "succeeded", error: null },
    });
    const adminDashHtml = renderWithProviders(
      React.createElement(AdminDashboard),
      adminCtx.store,
      ["/admin-dashboard"]
    );
    assert.ok(adminDashHtml.includes("Command Center") || adminDashHtml.includes(adminUser.name));
  });
});
