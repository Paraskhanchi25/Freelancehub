import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { aiBlueprintService } from "../../services/aiBlueprintService";

export const generateBlueprint = createAsyncThunk(
  "blueprint/generateBlueprint",
  async (params, { rejectWithValue }) => {
    try {
      return await aiBlueprintService.generateBlueprint(params);
    } catch (err) {
      return rejectWithValue(err.message || "Blueprint generation failed.");
    }
  }
);

export const generateBlueprintFromJob = createAsyncThunk(
  "blueprint/generateBlueprintFromJob",
  async (job, { rejectWithValue }) => {
    try {
      return await aiBlueprintService.generateBlueprintFromJob(job);
    } catch (err) {
      return rejectWithValue(err.message || "Blueprint generation failed.");
    }
  }
);

export const verifyAndSaveGeminiKey = createAsyncThunk(
  "blueprint/verifyAndSaveGeminiKey",
  async (key, { rejectWithValue }) => {
    try {
      await aiBlueprintService.testApiKey(key);
      aiBlueprintService.saveCustomApiKey(key);
      return {
        hasKey: true,
        source: "local",
      };
    } catch (err) {
      return rejectWithValue(err.message || "API key verification failed.");
    }
  }
);

const blueprintSlice = createSlice({
  name: "blueprint",
  initialState: {
    blueprint: null,
    loading: false,
    activeTab: "architecture",
    error: null,
    keyTesting: false,
    keyStatus: {
      hasKey: aiBlueprintService.hasApiKey(),
      source: aiBlueprintService.getKeySource(),
    },
  },
  reducers: {
    setActiveBlueprintTab(state, action) {
      state.activeTab = action.payload;
    },
    clearBlueprint(state) {
      state.blueprint = null;
      state.error = null;
    },
    clearGeminiKey(state) {
      aiBlueprintService.clearCustomApiKey();
      state.keyStatus = {
        hasKey: aiBlueprintService.hasApiKey(),
        source: aiBlueprintService.getKeySource(),
      };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(generateBlueprint.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(generateBlueprint.fulfilled, (state, action) => {
        state.loading = false;
        state.blueprint = action.payload;
        state.activeTab = "architecture";
      })
      .addCase(generateBlueprint.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(generateBlueprintFromJob.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(generateBlueprintFromJob.fulfilled, (state, action) => {
        state.loading = false;
        state.blueprint = action.payload;
        state.activeTab = "architecture";
      })
      .addCase(generateBlueprintFromJob.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(verifyAndSaveGeminiKey.pending, (state) => {
        state.keyTesting = true;
      })
      .addCase(verifyAndSaveGeminiKey.fulfilled, (state, action) => {
        state.keyTesting = false;
        state.keyStatus = action.payload;
      })
      .addCase(verifyAndSaveGeminiKey.rejected, (state) => {
        state.keyTesting = false;
      });
  },
});

export const { setActiveBlueprintTab, clearBlueprint, clearGeminiKey } =
  blueprintSlice.actions;

export const selectBlueprint = (state) => state.blueprint.blueprint;
export const selectBlueprintLoading = (state) => state.blueprint.loading;
export const selectBlueprintActiveTab = (state) => state.blueprint.activeTab;
export const selectBlueprintKeyStatus = (state) => state.blueprint.keyStatus;
export const selectBlueprintKeyTesting = (state) => state.blueprint.keyTesting;

export default blueprintSlice.reducer;
