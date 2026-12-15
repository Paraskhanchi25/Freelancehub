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

describe("Jobs, Proposals & Talent Redux Slices", () => {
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

  it("fetches jobs, fetches detail by id, creates, updates, and deletes jobs", async () => {
    const { store, jobsMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const jobs = await store.dispatch(jobsMod.fetchJobs()).unwrap();
    assert.ok(Array.isArray(jobs) && jobs.length > 0);
    assert.equal(jobsMod.selectJobsStatus(store.getState()), "succeeded");

    const created = await store
      .dispatch(
        jobsMod.createJob({
          title: "  Redux Architecture Refactor  ",
          category: "Web Development",
          description: "Migrate state cleanly to RTK.",
          skills: "React, Redux Toolkit, Vite",
          budget: "18,000",
          client: "Himakshi",
          clientId: "usr-1",
          clientEmail: "himakshi@example.com",
        })
      )
      .unwrap();

    assert.equal(created.title, "Redux Architecture Refactor");
    assert.deepEqual(created.skills, ["React", "Redux Toolkit", "Vite"]);
    assert.equal(created.status, "Active");
    assert.equal(jobsMod.selectAllJobs(store.getState())[0].id, created.id);

    const detail = await store.dispatch(jobsMod.fetchJobById(created.id)).unwrap();
    assert.equal(detail.id, created.id);
    assert.equal(jobsMod.selectSelectedJob(store.getState())?.title, created.title);

    await store
      .dispatch(
        jobsMod.updateJob({
          id: created.id,
          updatedFields: { status: "Closed", budget: "20,000" },
        })
      )
      .unwrap();

    assert.equal(jobsMod.selectSelectedJob(store.getState())?.status, "Closed");
    assert.equal(
      jobsMod.selectAllJobs(store.getState()).find((j) => j.id === created.id)?.budget,
      "20,000"
    );

    await store.dispatch(jobsMod.deleteJob(created.id)).unwrap();
    assert.equal(jobsMod.selectSelectedJob(store.getState()), null);
    assert.equal(
      jobsMod.selectAllJobs(store.getState()).some((j) => j.id === created.id),
      false
    );

    store.dispatch(jobsMod.clearSelectedJob());
    assert.equal(jobsMod.selectJobDetailStatus(store.getState()), "idle");
  });

  it("creates proposals, updates proposal status, withdraws proposals, and increments job proposal counter", async () => {
    const { store, jobsMod, proposalsMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const jobs = await store.dispatch(jobsMod.fetchJobs()).unwrap();
    const targetJob = jobs[0];
    const initialProposalsCount = Number(targetJob.proposals) || 0;

    await store.dispatch(jobsMod.fetchJobById(targetJob.id)).unwrap();
    await store.dispatch(proposalsMod.fetchProposals()).unwrap();
    assert.equal(proposalsMod.selectProposalsStatus(store.getState()), "succeeded");

    const proposal = await store
      .dispatch(
        proposalsMod.createProposal({
          jobId: targetJob.id,
          jobTitle: targetJob.title,
          clientId: targetJob.clientId || "usr-1",
          freelancerId: "usr-999",
          freelancerName: "Test Freelancer",
          freelancerEmail: "freelancer@example.com",
          bidAmount: "15000",
          estimatedDays: "1 week",
          coverLetter: "Ready to deliver.",
        })
      )
      .unwrap();

    assert.equal(proposal.status, "Under Review");
    assert.equal(
      jobsMod.selectSelectedJob(store.getState())?.proposals,
      initialProposalsCount + 1
    );
    assert.equal(
      jobsMod.selectAllJobs(store.getState()).find((j) => j.id === targetJob.id)?.proposals,
      initialProposalsCount + 1
    );

    await store
      .dispatch(proposalsMod.updateProposalStatus({ id: proposal.id, status: "Hired" }))
      .unwrap();
    assert.equal(
      proposalsMod.selectAllProposals(store.getState()).find((p) => p.id === proposal.id)?.status,
      "Hired"
    );

    await store.dispatch(proposalsMod.deleteProposal(proposal.id)).unwrap();
    assert.equal(
      proposalsMod.selectAllProposals(store.getState()).some((p) => p.id === proposal.id),
      false
    );
  });

  it("blends static freelancers with registered freelancer users and strips usr- prefix on lookup", async () => {
    const { store, authMod, talentMod } = await createAppTestStore(viteServer, {
      auth: { ...CLEAN_AUTH_STATE },
    });

    const registered = await store
      .dispatch(
        authMod.signupUser({
          name: "Unique Talent Dev",
          email: "uniquetalent@example.com",
          password: "password123",
          role: "freelancer",
          title: "Full-Stack Specialist",
          skills: "TypeScript, GraphQL",
          hourlyRate: "1500",
        })
      )
      .unwrap();

    const list = await store.dispatch(talentMod.fetchFreelancers()).unwrap();
    assert.equal(talentMod.selectTalentStatus(store.getState()), "succeeded");
    assert.ok(list.some((p) => p.email === "uniquetalent@example.com" || p.name === "Unique Talent Dev"));

    // Lookup using usr-prefixed id and stripped id
    const foundDirect = await store.dispatch(talentMod.fetchFreelancerById(registered.id)).unwrap();
    assert.equal(foundDirect?.name, "Unique Talent Dev");

    const strippedId = String(registered.id).replace(/^usr-/, "");
    const foundStripped = await store.dispatch(talentMod.fetchFreelancerById(strippedId)).unwrap();
    assert.equal(foundStripped?.name, "Unique Talent Dev");
    assert.equal(talentMod.selectSelectedTalent(store.getState())?.name, "Unique Talent Dev");

    store.dispatch(talentMod.clearSelectedTalent());
    assert.equal(talentMod.selectSelectedTalent(store.getState()), null);
    assert.equal(talentMod.selectTalentDetailStatus(store.getState()), "idle");
  });
});
