import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { proposalService } from "../../services/proposalService";

export const fetchProposals = createAsyncThunk(
  "proposals/fetchProposals",
  async (_, { rejectWithValue }) => {
    try {
      return await proposalService.getProposals();
    } catch (err) {
      return rejectWithValue(err.message || "Failed to load proposals.");
    }
  }
);

export const createProposal = createAsyncThunk(
  "proposals/createProposal",
  async (proposalData, { rejectWithValue }) => {
    try {
      return await proposalService.createProposal(proposalData);
    } catch (err) {
      return rejectWithValue(err.message || "Failed to submit proposal.");
    }
  }
);

export const updateProposalStatus = createAsyncThunk(
  "proposals/updateProposalStatus",
  async ({ id, status }, { rejectWithValue }) => {
    try {
      const updated = await proposalService.updateProposalStatus(id, status);
      return updated || { id, status };
    } catch (err) {
      return rejectWithValue(err.message || "Failed to update proposal status.");
    }
  }
);

export const deleteProposal = createAsyncThunk(
  "proposals/deleteProposal",
  async (id, { rejectWithValue }) => {
    try {
      await proposalService.deleteProposal(id);
      return id;
    } catch (err) {
      return rejectWithValue(err.message || "Failed to delete proposal.");
    }
  }
);

const proposalsSlice = createSlice({
  name: "proposals",
  initialState: {
    items: [],
    status: "idle",
    error: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProposals.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchProposals.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.items = action.payload || [];
      })
      .addCase(fetchProposals.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })
      .addCase(createProposal.fulfilled, (state, action) => {
        if (action.payload) {
          state.items = [action.payload, ...state.items];
        }
      })
      .addCase(updateProposalStatus.fulfilled, (state, action) => {
        const updated = action.payload;
        if (!updated) return;
        state.items = state.items.map((p) =>
          String(p.id) === String(updated.id) ? { ...p, ...updated } : p
        );
      })
      .addCase(deleteProposal.fulfilled, (state, action) => {
        state.items = state.items.filter(
          (p) => String(p.id) !== String(action.payload)
        );
      });
  },
});

export const selectAllProposals = (state) => state.proposals.items;
export const selectProposalsStatus = (state) => state.proposals.status;
export const selectProposalsError = (state) => state.proposals.error;

export default proposalsSlice.reducer;
