// Small shared components: the role badge, the confirm dialog and the route guard.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeUser, renderApp } from "../test/utils";
import ConfirmModal from "./ConfirmModal/ConfirmModal";
import RequireAuth from "./RequireAuth/RequireAuth";
import RoleBadge from "./RoleBadge/RoleBadge";

describe("RoleBadge", () => {
  it("shows nothing for plain users", () => {
    const { container } = render(<RoleBadge role="USER" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows an icon with the role's name in a tooltip for higher roles", () => {
    render(<RoleBadge role="ADMIN" />);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent("Admin");
  });
});

describe("ConfirmModal", () => {
  it("asks, and calls back for Cancel and the action", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <ConfirmModal
        isOpen
        title="Delete post?"
        message="Are you sure you want to delete this post?"
        confirmLabel="Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByText("Are you sure you want to delete this post?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete", hidden: true }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Cancel", hidden: true }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe("RequireAuth", () => {
  it("sends logged-out visitors to the feed", () => {
    renderApp(<RequireAuth />, { path: "/settings" });
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/);
  });

  it("waits for the first /me before deciding", () => {
    renderApp(<RequireAuth />, { path: "/settings", checked: false });
    expect(screen.getByTestId("location")).toHaveTextContent("/settings");
  });

  it("lets logged-in users through", () => {
    renderApp(<RequireAuth />, { path: "/settings", user: makeUser() });
    expect(screen.getByTestId("location")).toHaveTextContent("/settings");
  });
});
