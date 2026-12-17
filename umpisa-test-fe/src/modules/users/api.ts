import { isAxiosError } from "axios";
import { api } from "../common/helpers";
import type { Role } from "../auth/api";

/** What GET /api/users/:username returns. */
export interface Profile {
  id: number;
  username: string;
  /** Already in the user's chosen name format. */
  displayName: string;
  role: Role;
  bio: string | null;
  isPrivate: boolean;
  hasAvatar: boolean;
  hasCover: boolean;
}

/** A profile, or why it can't be shown: private (401, not logged in) or not found (404). */
export type ProfileResult =
  | { status: "ok"; profile: Profile }
  | { status: "private" }
  | { status: "not-found" };

/** GET /api/users/:username */
export async function getProfile(username: string): Promise<ProfileResult> {
  try {
    const { data } = await api.get<Profile>(`/users/${encodeURIComponent(username)}`);
    return { status: "ok", profile: data };
  } catch (error) {
    if (isAxiosError(error)) {
      if (error.response?.status === 401) return { status: "private" };
      if (error.response?.status === 404) return { status: "not-found" };
    }
    throw error;
  }
}

/** The address of a user's avatar or cover image, for an <img> src. */
export function mediaUrl(username: string, kind: "avatar" | "cover") {
  return `${api.defaults.baseURL}/users/${encodeURIComponent(username)}/${kind}`;
}
