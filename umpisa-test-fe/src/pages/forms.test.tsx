// The composer and the password form: what they send, and what they show.
// (ninesync adds a visually hidden "required" to required fields' labels.)
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import * as authApi from "../modules/auth/api";
import * as postsApi from "../modules/posts/api";
import { makeUser, renderApp } from "../test/utils";
import Composer from "./Feed/Composer";
import Login from "./Login/Main/Login";
import PasswordSettings from "./Settings/Password/PasswordSettings";

describe("Composer", () => {
  it("expands from one field into Title, Body and Post, then posts", async () => {
    const create = vi.spyOn(postsApi, "createPost").mockResolvedValue(42);
    const onPosted = vi.fn();
    const user = userEvent.setup();
    renderApp(<Composer onPosted={onPosted} />);

    expect(screen.queryByLabelText(/^Title/)).not.toBeInTheDocument();
    await user.click(screen.getByPlaceholderText("Write a post…"));
    await user.type(screen.getByLabelText(/^Title/), "Hello");
    await user.type(screen.getByLabelText(/^Body/), "First post");
    await user.click(screen.getByRole("button", { name: "Post" }));

    expect(create).toHaveBeenCalledWith("Hello", "First post");
    expect(onPosted).toHaveBeenCalledWith(42);
    expect(screen.queryByLabelText(/^Title/)).not.toBeInTheDocument(); // collapsed again
  });

  it("shows the API's error and keeps what was typed", async () => {
    vi.spyOn(postsApi, "createPost").mockRejectedValue(
      new AxiosError("x", "ERR", undefined, undefined, {
        status: 403,
        data: { message: "Change your temporary password first" },
      } as AxiosResponse),
    );
    const user = userEvent.setup();
    renderApp(<Composer onPosted={vi.fn()} />);
    await user.click(screen.getByPlaceholderText("Write a post…"));
    await user.type(screen.getByLabelText(/^Title/), "Hello");
    await user.type(screen.getByLabelText(/^Body/), "Text");
    await user.click(screen.getByRole("button", { name: "Post" }));
    expect(await screen.findByText("Change your temporary password first")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toHaveValue("Hello");
  });

  it("keeps Post disabled until the title and body are not blank, and shows errors only after blur", async () => {
    const user = userEvent.setup();
    renderApp(<Composer onPosted={vi.fn()} />);
    await user.click(screen.getByPlaceholderText("Write a post…"));
    const post = screen.getByRole("button", { name: "Post" });
    expect(post).toBeDisabled();
    expect(screen.queryByText("Title is required")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Title/), "   ");
    await user.tab();
    expect(screen.getByText("Title is required")).toBeInTheDocument();
    expect(screen.queryByText("Body is required")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Title/), "Hi");
    expect(screen.queryByText("Title is required")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Body/), "Text");
    expect(post).toBeEnabled();
  });

  it("Cancel collapses it and clears it", async () => {
    const user = userEvent.setup();
    renderApp(<Composer onPosted={vi.fn()} />);
    await user.click(screen.getByPlaceholderText("Write a post…"));
    await user.type(screen.getByLabelText(/^Title/), "Draft");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByPlaceholderText("Write a post…"));
    expect(screen.getByLabelText(/^Title/)).toHaveValue("");
  });
});

describe("PasswordSettings", () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>, current: string, next: string, repeat: string) => {
    await user.type(screen.getByLabelText("Old Password"), current);
    await user.type(screen.getByLabelText("New Password"), next);
    await user.type(screen.getByLabelText("Repeat Password"), repeat);
    await user.click(screen.getByRole("button", { name: "Submit" }));
  };

  it("checks the two new passwords match before asking the API", async () => {
    const change = vi.spyOn(authApi, "changePassword");
    const user = userEvent.setup();
    renderApp(<PasswordSettings />, { path: "/settings/password", user: makeUser() });
    await fill(user, "old-password", "New-password1!", "different");
    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    expect(change).not.toHaveBeenCalled();
  });

  it("disables Submit and shows no error until a field has been left", async () => {
    const user = userEvent.setup();
    renderApp(<PasswordSettings />, { path: "/settings/password", user: makeUser() });
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    expect(screen.queryByText(/is required|must be at least|needs a/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("New Password"), "abc");
    expect(screen.queryByText(/must be at least/)).not.toBeInTheDocument(); // still focused
    await user.tab();
    expect(screen.getByText("New password must be at least 8 characters")).toBeInTheDocument();
    await user.type(screen.getByLabelText("New Password"), "defgh"); // follows the typing from now on
    expect(screen.getByText("New password needs an uppercase letter")).toBeInTheDocument();
  });

  it.each([
    ["Abcdefg", "New password must be at least 8 characters"],
    ["ABCDEFG1!", "New password needs a lowercase letter"],
    ["abcdefg1!", "New password needs an uppercase letter"],
    ["Abcdefgh!", "New password needs a number"],
    ["Abcdefg12", "New password needs a special character (not a letter or a number)"],
  ])("rejects the new password %s", async (value, message) => {
    const user = userEvent.setup();
    renderApp(<PasswordSettings />, { path: "/settings/password", user: makeUser() });
    await user.type(screen.getByLabelText("New Password"), value);
    await user.tab();
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("enables Submit when everything is valid", async () => {
    const user = userEvent.setup();
    renderApp(<PasswordSettings />, { path: "/settings/password", user: makeUser() });
    await user.type(screen.getByLabelText("Old Password"), "anything");
    await user.type(screen.getByLabelText("New Password"), "New-password1!");
    await user.type(screen.getByLabelText("Repeat Password"), "New-password1!");
    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
  });

  it("on success forgets the user and goes to the login page", async () => {
    const change = vi.spyOn(authApi, "changePassword").mockResolvedValue();
    const user = userEvent.setup();
    const { auth } = renderApp(<PasswordSettings />, { path: "/settings/password", user: makeUser() });
    await fill(user, "old-password", "New-password1!", "New-password1!");
    expect(change).toHaveBeenCalledWith("old-password", "New-password1!");
    expect(auth.clearUser).toHaveBeenCalled();
    expect(screen.getByTestId("location")).toHaveTextContent("/login");
  });
});

describe("Login", () => {
  it("keeps Submit disabled for empty fields, with errors only after blur", async () => {
    const login = vi.spyOn(authApi, "login");
    const user = userEvent.setup();
    renderApp(<Login />, { path: "/login" });
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    expect(screen.queryByText("Username is required")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText(/^Username/));
    await user.tab();
    expect(screen.getByText("Username is required")).toBeInTheDocument();
    expect(screen.queryByText("Password is required")).not.toBeInTheDocument();
    await user.tab();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("does not apply the new-password rule: a weak existing password can log in", async () => {
    const login = vi.spyOn(authApi, "login").mockResolvedValue({} as Awaited<ReturnType<typeof authApi.login>>);
    const user = userEvent.setup();
    renderApp(<Login />, { path: "/login" });
    await user.type(screen.getByLabelText(/^Username/), "ann");
    await user.type(screen.getByLabelText(/^Password/), "abc");
    const submit = screen.getByRole("button", { name: "Submit" });
    expect(submit).toBeEnabled();
    await user.click(submit);
    expect(login).toHaveBeenCalledWith("ann", "abc");
  });

  it("links back to the feed", () => {
    renderApp(<Login />, { path: "/login" });
    expect(screen.getByRole("link", { name: "Back to the feed" })).toHaveAttribute("href", "/");
  });
});
