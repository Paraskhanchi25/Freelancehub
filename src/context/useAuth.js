import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  loginUser,
  signupUser,
  updateUserProfile,
  logoutUser,
  selectCurrentUser,
  selectAuthLoading,
} from "../store/slices/authSlice";

export function useAuth() {
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectCurrentUser);
  const loading = useAppSelector(selectAuthLoading);

  const login = (email, password) =>
    dispatch(loginUser({ email, password })).unwrap();

  const signup = (userData) => dispatch(signupUser(userData)).unwrap();

  const updateProfile = (updatedFields) => {
    if (!user) return Promise.resolve(null);
    return dispatch(
      updateUserProfile({ id: user.id, updatedFields })
    )
      .unwrap()
      .then((res) => res.updated);
  };

  const logout = () => dispatch(logoutUser());

  return { user, loading, login, signup, logout, updateProfile };
}
