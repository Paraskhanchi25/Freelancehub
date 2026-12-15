import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { jobService } from "../../services/jobService";
import { createProposal } from "./proposalsSlice";

export const fetchJobs = createAsyncThunk(
  "jobs/fetchJobs",
  async (_, { rejectWithValue }) => {
    try {
      return await jobService.getJobs();
    } catch (err) {
      return rejectWithValue(err.message || "Failed to load jobs.");
    }
  }
);

export const fetchJobById = createAsyncThunk(
  "jobs/fetchJobById",
  async (id, { rejectWithValue }) => {
    try {
      return await jobService.getJobById(id);
    } catch (err) {
      return rejectWithValue(err.message || "Failed to load job details.");
    }
  }
);

export const createJob = createAsyncThunk(
  "jobs/createJob",
  async (jobData, { rejectWithValue }) => {
    try {
      return await jobService.createJob(jobData);
    } catch (err) {
      return rejectWithValue(err.message || "Failed to post job.");
    }
  }
);

export const updateJob = createAsyncThunk(
  "jobs/updateJob",
  async ({ id, updatedFields }, { rejectWithValue }) => {
    try {
      const updated = await jobService.updateJob(id, updatedFields);
      return updated || { id, ...updatedFields };
    } catch (err) {
      return rejectWithValue(err.message || "Failed to update job.");
    }
  }
);

export const deleteJob = createAsyncThunk(
  "jobs/deleteJob",
  async (id, { rejectWithValue }) => {
    try {
      await jobService.deleteJob(id);
      return id;
    } catch (err) {
      return rejectWithValue(err.message || "Failed to delete job.");
    }
  }
);

const jobsSlice = createSlice({
  name: "jobs",
  initialState: {
    items: [],
    selectedJob: null,
    status: "idle",
    detailStatus: "idle",
    error: null,
  },
  reducers: {
    clearSelectedJob(state) {
      state.selectedJob = null;
      state.detailStatus = "idle";
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchJobs.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchJobs.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.items = action.payload || [];
      })
      .addCase(fetchJobs.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })
      .addCase(fetchJobById.pending, (state) => {
        state.detailStatus = "loading";
        state.error = null;
      })
      .addCase(fetchJobById.fulfilled, (state, action) => {
        state.detailStatus = "succeeded";
        state.selectedJob = action.payload || null;
      })
      .addCase(fetchJobById.rejected, (state, action) => {
        state.detailStatus = "failed";
        state.selectedJob = null;
        state.error = action.payload;
      })
      .addCase(createJob.fulfilled, (state, action) => {
        if (action.payload) {
          state.items = [action.payload, ...state.items];
        }
      })
      .addCase(updateJob.fulfilled, (state, action) => {
        const updated = action.payload;
        if (!updated) return;
        state.items = state.items.map((j) =>
          String(j.id) === String(updated.id) ? { ...j, ...updated } : j
        );
        if (state.selectedJob && String(state.selectedJob.id) === String(updated.id)) {
          state.selectedJob = { ...state.selectedJob, ...updated };
        }
      })
      .addCase(deleteJob.fulfilled, (state, action) => {
        const deletedId = action.payload;
        state.items = state.items.filter((j) => String(j.id) !== String(deletedId));
        if (state.selectedJob && String(state.selectedJob.id) === String(deletedId)) {
          state.selectedJob = null;
        }
      })
      // Keep job proposal counters in sync when a proposal is created
      .addCase(createProposal.fulfilled, (state, action) => {
        const created = action.payload;
        if (!created?.jobId) return;
        state.items = state.items.map((j) =>
          String(j.id) === String(created.jobId)
            ? { ...j, proposals: (Number(j.proposals) || 0) + 1 }
            : j
        );
        if (
          state.selectedJob &&
          String(state.selectedJob.id) === String(created.jobId)
        ) {
          state.selectedJob = {
            ...state.selectedJob,
            proposals: (Number(state.selectedJob.proposals) || 0) + 1,
          };
        }
      });
  },
});

export const { clearSelectedJob } = jobsSlice.actions;

export const selectAllJobs = (state) => state.jobs.items;
export const selectJobsStatus = (state) => state.jobs.status;
export const selectSelectedJob = (state) => state.jobs.selectedJob;
export const selectJobDetailStatus = (state) => state.jobs.detailStatus;
export const selectJobsError = (state) => state.jobs.error;

export default jobsSlice.reducer;
