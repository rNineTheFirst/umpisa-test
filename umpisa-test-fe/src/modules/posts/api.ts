import { isAxiosError } from "axios";
import { api } from "../common/helpers";
import type { Role } from "../auth/api";

/** The six reactions, in the order the picker shows them. */
export const REACTIONS = [
  { id: "LAUGH", emoji: "😂", label: "Laugh" },
  { id: "LIKE", emoji: "👍", label: "Like" },
  { id: "HEART", emoji: "❤️", label: "Heart" },
  { id: "SAD", emoji: "😢", label: "Sad" },
  { id: "WOW", emoji: "😮", label: "Wow" },
  { id: "CLAP", emoji: "👏", label: "Clap" },
] as const;

export type Reaction = (typeof REACTIONS)[number]["id"];
export type ReactionCounts = Partial<Record<Reaction, number>>;

export interface Author {
  username: string;
  displayName: string;
  role: Role;
  hasAvatar: boolean;
}

/** A row of GET /api/posts. */
export interface FeedItem {
  id: number;
  title: string;
  /** The first 500 characters of the body; the card clamps it to 3 lines. */
  excerpt: string;
  createdAt: string;
  updatedAt: string | null;
  author: Author;
  counts: { reactions: number; comments: number; shares: number };
  /** Reaction counts by kind, and the viewer's own, for the card's reaction picker. */
  reactions: ReactionCounts;
  myReaction: Reaction | null;
  canEdit: boolean;
  canDelete: boolean;
}

export type FeedSort = "newest" | "trending";

/** GET /api/posts: 20 per page. Pass the first page's `asOf` to later pages. */
export async function getFeed(sort: FeedSort, offset: number, asOf?: string) {
  const { data } = await api.get<{ asOf: string; items: FeedItem[] }>("/posts", {
    params: { sort, offset, asOf },
  });
  return data;
}

/** GET /api/posts/:id */
export interface PostDetail {
  id: number;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string | null;
  author: Author;
  reactions: ReactionCounts;
  myReaction: Reaction | null;
  counts: { comments: number; shares: number };
  canEdit: boolean;
  canDelete: boolean;
}

/** A post, or why it can't be shown: private (401, not logged in) or not found (404). */
export type PostResult = { status: "ok"; post: PostDetail } | { status: "private" } | { status: "not-found" };

export async function getPost(id: number): Promise<PostResult> {
  try {
    const { data } = await api.get<PostDetail>(`/posts/${id}`);
    return { status: "ok", post: data };
  } catch (error) {
    if (isAxiosError(error)) {
      if (error.response?.status === 401) return { status: "private" };
      if (error.response?.status === 404) return { status: "not-found" };
    }
    throw error;
  }
}

export async function createPost(title: string, body: string) {
  const { data } = await api.post<{ id: number }>("/posts", { title, body });
  return data.id;
}

export async function updatePost(id: number, fields: { title?: string; body?: string }) {
  await api.patch(`/posts/${id}`, fields);
}

export async function deletePost(id: number) {
  await api.delete(`/posts/${id}`);
}

/** A row of GET /api/posts/:id/comments. */
export interface CommentItem {
  id: number;
  body: string;
  createdAt: string;
  updatedAt: string | null;
  author: Author;
  reactions: ReactionCounts;
  myReaction: Reaction | null;
  canEdit: boolean;
  canDelete: boolean;
}

/** GET /api/posts/:id/comments: 20 per page, oldest first. */
export async function getComments(postId: number, offset: number) {
  const { data } = await api.get<{ total: number; items: CommentItem[] }>(`/posts/${postId}/comments`, {
    params: { offset },
  });
  return data;
}

export async function createComment(postId: number, body: string) {
  const { data } = await api.post<{ id: number }>(`/posts/${postId}/comments`, { body });
  return data.id;
}

export async function updateComment(id: number, body: string) {
  await api.patch(`/comments/${id}`, { body });
}

export async function deleteComment(id: number) {
  await api.delete(`/comments/${id}`);
}

export type ReactionTarget = { kind: "post" | "comment"; id: number };
const base = ({ kind, id }: ReactionTarget) => `/${kind === "post" ? "posts" : "comments"}/${id}`;

/** Sets or changes your reaction; null removes it. */
export async function setReaction(target: ReactionTarget, reaction: Reaction | null) {
  if (reaction) await api.put(`${base(target)}/reaction`, { reaction });
  else await api.delete(`${base(target)}/reaction`);
}

export interface Reactor {
  userId: number;
  username: string;
  displayName: string;
  reaction: Reaction;
  canDelete: boolean;
}

export async function getReactors(target: ReactionTarget) {
  const { data } = await api.get<Reactor[]>(`${base(target)}/reactions`);
  return data;
}

/** Deletes someone's reaction (Moderators and up, by role). */
export async function deleteReactionOf(target: ReactionTarget, userId: number) {
  await api.delete(`${base(target)}/reactions/${userId}`);
}

/** POST /api/posts/:id/shares: a token for the copied link. */
export async function createShare(postId: number) {
  const { data } = await api.post<{ token: string }>(`/posts/${postId}/shares`);
  return data.token;
}

/** POST /api/shares/:token/visits */
export async function recordShareVisit(token: string) {
  await api.post(`/shares/${encodeURIComponent(token)}/visits`);
}

/** GET /api/users/:username/posts: a profile's posts, newest first, 20 per page. */
export async function getUserPosts(username: string, offset: number, asOf?: string) {
  const { data } = await api.get<{ asOf: string; items: FeedItem[] }>(`/users/${encodeURIComponent(username)}/posts`, {
    params: { offset, asOf },
  });
  return data;
}

/** A row of GET /api/users/:username/comments. */
export interface UserComment {
  id: number;
  body: string;
  createdAt: string;
  updatedAt: string | null;
  post: { id: number; title: string };
}

export async function getUserComments(username: string, offset: number) {
  const { data } = await api.get<{ items: UserComment[] }>(`/users/${encodeURIComponent(username)}/comments`, {
    params: { offset },
  });
  return data;
}

/** A row of GET /api/users/:username/reactions. */
export interface UserReaction {
  kind: "post" | "comment";
  reaction: Reaction;
  createdAt: string;
  post: { id: number; title: string };
  commentId: number | null;
}

export async function getUserReactions(username: string, offset: number) {
  const { data } = await api.get<{ items: UserReaction[] }>(`/users/${encodeURIComponent(username)}/reactions`, {
    params: { offset },
  });
  return data;
}
