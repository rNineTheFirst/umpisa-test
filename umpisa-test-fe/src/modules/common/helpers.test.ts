import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { getErrorMessage, plural } from "./helpers";

const apiError = (data: unknown) =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, { data, status: 400 } as AxiosResponse);

describe("getErrorMessage", () => {
  it("uses the API's message", () => {
    expect(getErrorMessage(apiError({ message: "Title is required" }))).toBe("Title is required");
  });

  it("joins a list of validation messages", () => {
    expect(getErrorMessage(apiError({ message: ["title too long", "body missing"] }))).toBe(
      "title too long. body missing",
    );
  });

  it("falls back to the error's own message, or the value itself", () => {
    expect(getErrorMessage(apiError({}))).toBe("Request failed");
    expect(getErrorMessage(new Error("Network down"))).toBe("Network down");
    expect(getErrorMessage("plain")).toBe("plain");
  });
});

describe("plural", () => {
  it("uses the singular only for exactly one", () => {
    expect(plural(1, "comment")).toBe("1 comment");
    expect(plural(0, "comment")).toBe("0 comments");
    expect(plural(2, "share")).toBe("2 shares");
  });

  it("takes an irregular plural", () => {
    expect(plural(3, "reply", "replies")).toBe("3 replies");
  });
});
