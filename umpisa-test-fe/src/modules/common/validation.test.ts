import { describe, expect, it } from "vitest";
import {
  validateExistingPassword,
  validateNewPassword,
  validateOptional,
  validateRepeat,
  validateRequired,
  validateUsername,
} from "./validation";

describe("validateRequired / validateOptional", () => {
  it("treats whitespace only as blank", () => {
    expect(validateRequired("Title", "  \n ", 10)).toBe("Title is required");
    expect(validateRequired("Title", "a", 10)).toBeUndefined();
  });
  it("checks the maximum length", () => {
    expect(validateRequired("Title", "a".repeat(11), 10)).toBe("Title must be 10 characters or fewer");
    expect(validateOptional("Bio", "a".repeat(11), 10)).toBe("Bio must be 10 characters or fewer");
    expect(validateOptional("Bio", "", 10)).toBeUndefined();
  });
});

describe("validateUsername", () => {
  it("only checks the length, not the characters", () => {
    expect(validateUsername("")).toBe("Username is required");
    expect(validateUsername("a b!@#")).toBeUndefined();
    expect(validateUsername("a".repeat(50))).toBeUndefined();
    expect(validateUsername("a".repeat(51))).toBeDefined();
  });
});

describe("validateExistingPassword", () => {
  it("only checks for empty (and the byte limit)", () => {
    expect(validateExistingPassword("Password", "")).toBe("Password is required");
    expect(validateExistingPassword("Password", "abc")).toBeUndefined();
    expect(validateExistingPassword("Password", "a".repeat(4097))).toBeDefined();
  });
});

describe("validateNewPassword", () => {
  it("accepts a password with every kind", () => {
    expect(validateNewPassword("Abcdef1!")).toBeUndefined();
    expect(validateNewPassword("Abcdef1 ")).toBeUndefined(); // a space is a special character
  });
  it("names the first missing kind", () => {
    expect(validateNewPassword("")).toBe("New password is required");
    expect(validateNewPassword("Ab1!")).toMatch(/at least 8/);
    expect(validateNewPassword("ABCDEFG1!")).toMatch(/lowercase/);
    expect(validateNewPassword("abcdefg1!")).toMatch(/uppercase/);
    expect(validateNewPassword("Abcdefgh!")).toMatch(/number/);
    expect(validateNewPassword("Abcdefg12")).toMatch(/special/);
  });
  it("limits to 4096 UTF-8 bytes", () => {
    expect(validateNewPassword("Aa1!" + "a".repeat(4092))).toBeUndefined();
    expect(validateNewPassword("Aa1!" + "a".repeat(4093))).toBe("New password is too long");
    expect(validateNewPassword("Aa1!" + "é".repeat(2047))).toBeDefined(); // 2 bytes each
  });
});

describe("validateRepeat", () => {
  it("requires a match", () => {
    expect(validateRepeat("a", "a")).toBeUndefined();
    expect(validateRepeat("a", "b")).toBe("Passwords do not match");
  });
});
