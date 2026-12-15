import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { talentService } from "../../services/talentService";
import { signupUser, updateUserProfile } from "./authSlice";

export const fetchFreelancers = createAsyncThunk(
  "talent/fetchFreelancers",
  async (_, { rejectWithValue }) => {
    try {
      return await talentService.getFreelancers();
    } catch (err) {
      return rejectWithValue(err.message || "Failed to load freelancers.");
    }
  }
);

export const fetchFreelancerById = createAsyncThunk(
  "talent/fetchFreelancerById",
  async (id, { rejectWithValue }) => {
    try {
      return await talentService.getFreelancerById(id);
    } catch (err) {
      return rejectWithValue(err.message || "Failed to load freelancer profile.");
    }
  }
);

const talentSlice = createSlice({
  name: "talent",
  initialState: {
    items: [],
    selectedTalent: null,
    status: "idle",
    detailStatus: "idle",
    error: null,
  },
  reducers: {
    clearSelectedTalent(state) {
      state.selectedTalent = null;
      state.detailStatus = "idle";
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFreelancers.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchFreelancers.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.items = action.payload || [];
      })
      .addCase(fetchFreelancers.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })
      .addCase(fetchFreelancerById.pending, (state) => {
        state.detailStatus = "loading";
        state.error = null;
      })
      .addCase(fetchFreelancerById.fulfilled, (state, action) => {
        state.detailStatus = "succeeded";
        state.selectedTalent = action.payload || null;
      })
      .addCase(fetchFreelancerById.rejected, (state, action) => {
        state.detailStatus = "failed";
        state.selectedTalent = null;
        state.error = action.payload;
      })
      // Invalidate talent directory cache when a user signs up or updates profile
      .addCase(signupUser.fulfilled, (state) => {
        state.status = "idle";
      })
      .addCase(updateUserProfile.fulfilled, (state) => {
        state.status = "idle";
      });
  },
});

export const { clearSelectedTalent } = talentSlice.actions;

export const selectAllFreelancers = (state) => state.talent.items;
export const selectTalentStatus = (state) => state.talent.status;
export const selectSelectedTalent = (state) => state.talent.selectedTalent;
export const selectTalentDetailStatus = (state) => state.talent.detailStatus;

export default talentSlice.reducer;
