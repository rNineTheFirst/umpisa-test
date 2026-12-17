import { isAxiosError } from "axios";
import { api } from "../common/helpers";

export type Role = "USER" | "MODERATOR" | "ADMIN" | "ROOT";
export type UserStatus = "TEMP" | "NORMAL" | "DELETED";
export type NameFormat = "FULL" | "DEFAULT" | "COMPACT";

/** Highest last. The API decides by the roles table's levels; this order is only for what the UI offers. */
export const ROLE_ORDER: Role[] = ["USER", "MODERATOR", "ADMIN", "ROOT"];

/** What GET /api/auth/me returns. */
export interface User {
  id: number;
  username: string;
  role: Role;
  user_status: UserStatus;
  f_name: string;
  m_name: string | null;
  l_name: string;
  name_format: NameFormat;
  bio: string | null;
  is_private: boolean;
  has_avatar: boolean;
  has_cover: boolean;
}

/** What POST /api/auth/login returns. */
export type LoginResult = Pick<User, "id" | "username" | "role" | "user_status">;

/** POST /api/auth/login: sets the session cookie. */
export async function login(username: string, password: string) {
  const { data } = await api.post<LoginResult>("/auth/login", { username, password });
  return data;
}

/** GET /api/auth/me: the logged-in user, or null when not logged in (401). */
export async function getMe(): Promise<User | null> {
  try {
    const { data } = await api.get<User>("/auth/me");
    return data;
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) return null;
    throw error;
  }
}

/** POST /api/auth/logout: ends this browser's session. */
export async function logout() {
  await api.post("/auth/logout");
}

/** The account created by `npm run db:root`: always private (the API refuses to make it public). */
export const ROOT_USERNAME = "root";

/** What PATCH /api/account/profile takes: only the fields sent are saved. */
export interface ProfileSettings {
  fName?: string;
  mName?: string;
  lName?: string;
  bio?: string;
  nameFormat?: NameFormat;
  isPrivate?: boolean;
}

/** PATCH /api/account/profile: 403 when the root account asks to be public, or for TEMP users. */
export async function updateProfile(settings: ProfileSettings) {
  await api.patch("/account/profile", settings);
}

/** PUT /api/account/avatar or /cover (multipart, field `file`). */
export async function uploadImage(kind: "avatar" | "cover", file: File) {
  const form = new FormData();
  form.append("file", file);
  await api.put(`/account/${kind}`, form);
}

/** DELETE /api/account/avatar or /cover. */
export async function removeImage(kind: "avatar" | "cover") {
  await api.delete(`/account/${kind}`);
}

/** PATCH /api/account/password: also ends all of the user's sessions. */
export async function changePassword(currentPassword: string, newPassword: string) {
  await api.patch("/account/password", { currentPassword, newPassword });
}
