import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { authService } from "../../services/authService";

export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async ({ email, password }, { rejectWithValue }) => {
    try {
      return await authService.login(email, password);
    } catch (err) {
      return rejectWithValue(err.message || "Failed to log in.");
    }
  }
);

export const signupUser = createAsyncThunk(
  "auth/signupUser",
  async (userData, { rejectWithValue }) => {
    try {
      return await authService.signup(userData);
    } catch (err) {
      return rejectWithValue(err.message || "Failed to create account.");
    }
  }
);

export const updateUserProfile = createAsyncThunk(
  "auth/updateUserProfile",
  async ({ id, updatedFields }, { rejectWithValue }) => {
    try {
      const updated = await authService.updateUser(id, updatedFields);
      return { id, updated: updated || updatedFields };
    } catch (err) {
      return rejectWithValue(err.message || "Failed to update profile.");
    }
  }
);

export const fetchUsers = createAsyncThunk(
  "auth/fetchUsers",
  async (_, { rejectWithValue }) => {
    try {
      return await authService.getUsers();
    } catch (err) {
      return rejectWithValue(err.message || "Failed to fetch users.");
    }
  }
);

export const provisionUserByAdmin = createAsyncThunk(
  "auth/provisionUserByAdmin",
  async (userData, { rejectWithValue }) => {
    try {
      return await authService.provisionUser(userData);
    } catch (err) {
      return rejectWithValue(err.message || "Failed to provision user.");
    }
  }
);

export const deleteUserAccount = createAsyncThunk(
  "auth/deleteUserAccount",
  async (userId, { rejectWithValue }) => {
    try {
      await authService.deleteUser(userId);
      return userId;
    } catch (err) {
      return rejectWithValue(err.message || "Failed to delete user.");
    }
  }
);

const initialState = {
  user: authService.getCurrentUser(),
  users: [],
  loading: false,
  usersStatus: "idle",
  error: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logoutUser(state) {
      authService.logout();
      state.user = null;
      state.error = null;
    },
    clearAuthError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Login
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Signup
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.usersStatus = "idle";
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Update profile / user
      .addCase(updateUserProfile.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateUserProfile.fulfilled, (state, action) => {
        state.loading = false;
        const { id, updated } = action.payload;
        if (state.user && String(state.user.id) === String(id)) {
          state.user = { ...state.user, ...updated };
        }
        state.users = state.users.map((u) =>
          String(u.id) === String(id) ? { ...u, ...updated } : u
        );
      })
      .addCase(updateUserProfile.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Admin fetch users
      .addCase(fetchUsers.pending, (state) => {
        state.usersStatus = "loading";
      })
      .addCase(fetchUsers.fulfilled, (state, action) => {
        state.usersStatus = "succeeded";
        state.users = action.payload || [];
      })
      .addCase(fetchUsers.rejected, (state, action) => {
        state.usersStatus = "failed";
        state.error = action.payload;
      })
      // Admin provision user
      .addCase(provisionUserByAdmin.fulfilled, (state, action) => {
        state.users = [action.payload, ...state.users];
      })
      // Admin delete user
      .addCase(deleteUserAccount.fulfilled, (state, action) => {
        state.users = state.users.filter(
          (u) => String(u.id) !== String(action.payload)
        );
      });
  },
});

export const { loginUser2, setUser } = authSlice.actions;
export const { logoutUser, clearAuthError } = authSlice.actions;

export const selectCurrentUser = (state) => state.auth.user;
export const selectAuthLoading = (state) => state.auth.loading;
export const selectAuthError = (state) => state.auth.error;
export const selectAllUsers = (state) => state.auth.users;
export const selectUsersStatus = (state) => state.auth.usersStatus;

export default authSlice.reducer;
