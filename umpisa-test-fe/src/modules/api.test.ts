// How the API helpers turn HTTP answers into results the pages use.
import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "./common/helpers";
import { getMe } from "./auth/api";
import { getPost, setReaction } from "./posts/api";
import { getProfile, mediaUrl } from "./users/api";

const httpError = (status: number) =>
  new AxiosError("failed", "ERR", undefined, undefined, { status, data: {} } as AxiosResponse);

describe("API client", () => {
  it("sends every request to VITE_API_URL/api with the session cookie", () => {
    expect(api.defaults.baseURL).toBe("http://api.test/api");
    expect(api.defaults.withCredentials).toBe(true);
  });
});

describe("getMe", () => {
  it("returns null when not logged in (401), and rethrows other errors", async () => {
    vi.spyOn(api, "get").mockRejectedValueOnce(httpError(401));
    await expect(getMe()).resolves.toBeNull();
    vi.spyOn(api, "get").mockRejectedValueOnce(httpError(500));
    await expect(getMe()).rejects.toBeInstanceOf(AxiosError);
  });
});

describe("getProfile and getPost", () => {
  it("map 401 to private and 404 to not-found", async () => {
    const get = vi.spyOn(api, "get");
    get.mockRejectedValueOnce(httpError(401));
    await expect(getProfile("ann")).resolves.toEqual({ status: "private" });
    get.mockRejectedValueOnce(httpError(404));
    await expect(getPost(3)).resolves.toEqual({ status: "not-found" });
  });

  it("encode the username in the address", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValueOnce({ data: { username: "a b" } });
    await expect(getProfile("a b")).resolves.toEqual({ status: "ok", profile: { username: "a b" } });
    expect(get).toHaveBeenCalledWith("/users/a%20b");
    expect(mediaUrl("a b", "avatar")).toBe("http://api.test/api/users/a%20b/avatar");
  });
});

describe("setReaction", () => {
  it("PUTs a reaction and DELETEs when it's removed", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({ data: null });
    const del = vi.spyOn(api, "delete").mockResolvedValue({ data: null });
    await setReaction({ kind: "comment", id: 7 }, "LIKE");
    expect(put).toHaveBeenCalledWith("/comments/7/reaction", { reaction: "LIKE" });
    await setReaction({ kind: "post", id: 3 }, null);
    expect(del).toHaveBeenCalledWith("/posts/3/reaction");
  });
});
