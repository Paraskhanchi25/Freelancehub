import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import jobsReducer from "./slices/jobsSlice";
import proposalsReducer from "./slices/proposalsSlice";
import talentReducer from "./slices/talentSlice";
import blueprintReducer from "./slices/blueprintSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    jobs: jobsReducer,
    proposals: proposalsReducer,
    talent: talentReducer,
    blueprint: blueprintReducer,
  },
});

export default store;
