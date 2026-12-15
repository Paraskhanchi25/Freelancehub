import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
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

describe("Auth Service & Redux Auth Slice", () => {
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

  it("logs in a valid client user, persists session without password, and supports logout", async () => {
    const { store, authMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const user = await store
      .dispatch(
        authMod.loginUser({
          email: "HIMAKSHI@example.com",
          password: "password123",
        })
      )
      .unwrap();

    assert.equal(user.email, "himakshi@example.com");
    assert.equal(user.role, "client");
    assert.equal("password" in user, false);
    assert.equal(authMod.selectCurrentUser(store.getState())?.id, user.id);

    const savedSession = JSON.parse(
      globalThis.localStorage.getItem("freelancehub_current_user")
    );
    assert.equal(savedSession.email, "himakshi@example.com");

    store.dispatch(authMod.logoutUser());
    assert.equal(authMod.selectCurrentUser(store.getState()), null);
    assert.equal(globalThis.localStorage.getItem("freelancehub_current_user"), null);
  });

  it("rejects invalid credentials and suspended accounts and clears errors", async () => {
    const { store, authMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    await assert.rejects(
      store
        .dispatch(
          authMod.loginUser({
            email: "himakshi@example.com",
            password: "wrong-password",
          })
        )
        .unwrap(),
      /Invalid email or password/
    );
    assert.equal(authMod.selectAuthError(store.getState()), "Invalid email or password.");

    store.dispatch(authMod.clearAuthError());
    assert.equal(authMod.selectAuthError(store.getState()), null);

    // Mark user suspended in mock API DB
    const target = env.getDb().users.find((u) => u.email === "himakshi@example.com");
    target.status = "Suspended";

    await assert.rejects(
      store
        .dispatch(
          authMod.loginUser({
            email: "himakshi@example.com",
            password: "password123",
          })
        )
        .unwrap(),
      /suspended/i
    );
  });

  it("registers client/freelancer accounts, blocks duplicate emails and public admin signup", async () => {
    const { store, authMod, talentMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    // Warm up talent cache first to test invalidation on signup
    await store.dispatch(talentMod.fetchFreelancers()).unwrap();
    assert.equal(talentMod.selectTalentStatus(store.getState()), "succeeded");

    // Block public admin registration
    await assert.rejects(
      store
        .dispatch(
          authMod.signupUser({
            name: "Rogue Admin",
            email: "rogue@example.com",
            password: "password123",
            role: "admin",
          })
        )
        .unwrap(),
      /Administrator accounts cannot be registered/
    );

    // Block duplicate email
    await assert.rejects(
      store
        .dispatch(
          authMod.signupUser({
            name: "Duplicate",
            email: "himakshi@example.com",
            password: "password123",
            role: "client",
          })
        )
        .unwrap(),
      /already exists/
    );

    // Successful freelancer signup
    const created = await store
      .dispatch(
        authMod.signupUser({
          name: "New Dev",
          email: "NewDev@Example.com",
          password: "password123",
          role: "freelancer",
          skills: "React, Redux, Node.js",
        })
      )
      .unwrap();

    assert.equal(created.email, "newdev@example.com");
    assert.equal(created.role, "freelancer");
    assert.deepEqual(created.skills, ["React", "Redux", "Node.js"]);
    assert.equal(created.profileCompleted, false);
    assert.equal(authMod.selectCurrentUser(store.getState())?.id, created.id);
    assert.equal(talentMod.selectTalentStatus(store.getState()), "idle");
  });

  it("allows admin provisioning without overwriting active admin session", async () => {
    const { store, authMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const admin = await store
      .dispatch(
        authMod.loginUser({
          email: "admin@freelancehub.com",
          password: "password123",
        })
      )
      .unwrap();
    assert.equal(admin.role, "admin");

    await store.dispatch(authMod.fetchUsers()).unwrap();
    const initialCount = authMod.selectAllUsers(store.getState()).length;

    const provisioned = await store
      .dispatch(
        authMod.provisionUserByAdmin({
          name: "Provisioned Freelancer",
          email: "provisioned@example.com",
          password: "password123",
          role: "freelancer",
          hourlyRate: "1200",
        })
      )
      .unwrap();

    assert.equal(provisioned.email, "provisioned@example.com");
    assert.equal(authMod.selectCurrentUser(store.getState())?.email, "admin@freelancehub.com");
    assert.equal(authMod.selectAllUsers(store.getState()).length, initialCount + 1);
  });

  it("updates user profile cleanly and strips role escalation attempts in PUT payload", async () => {
    const { store, authMod, talentMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const user = await store
      .dispatch(
        authMod.loginUser({
          email: "himakshi@example.com",
          password: "password123",
        })
      )
      .unwrap();

    await store.dispatch(talentMod.fetchFreelancers()).unwrap();
    await store.dispatch(authMod.fetchUsers()).unwrap();

    const result = await store
      .dispatch(
        authMod.updateUserProfile({
          id: user.id,
          updatedFields: {
            title: "Principal Product Director",
            bio: "Updated bio for testing",
            role: "admin",
            profileCompleted: true,
          },
        })
      )
      .unwrap();

    assert.equal(result.updated.title, "Principal Product Director");
    assert.equal(result.updated.role, "client");
    assert.equal(authMod.selectCurrentUser(store.getState())?.title, "Principal Product Director");
    assert.equal(talentMod.selectTalentStatus(store.getState()), "idle");

    const putReq = env.getRequests().find((r) => r.method === "PUT" && r.pathname.startsWith("/api/users/"));
    assert.ok(putReq);
    assert.equal("role" in putReq.body, false);
  });

  it("deletes a user account via deleteUserAccount thunk", async () => {
    const { store, authMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    await store.dispatch(authMod.fetchUsers()).unwrap();
    const beforeUsers = authMod.selectAllUsers(store.getState());
    const target = beforeUsers.find((u) => u.email !== "admin@freelancehub.com");
    assert.ok(target);

    await store.dispatch(authMod.deleteUserAccount(target.id)).unwrap();
    const afterUsers = authMod.selectAllUsers(store.getState());
    assert.equal(afterUsers.length, beforeUsers.length - 1);
    assert.equal(
      afterUsers.some((u) => String(u.id) === String(target.id)),
      false
    );
  });
});
