import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "../../test/utils";
import NotFound from "./NotFound";

describe("NotFound", () => {
  it("says the page is not found", () => {
    renderApp(<NotFound />, { path: "/xyz" });
    expect(screen.getByText("Page not found")).toBeInTheDocument();
  });

  it("has a button back to the feed", async () => {
    renderApp(<NotFound />, { path: "/xyz" });
    await userEvent.click(screen.getByRole("button", { name: "Back to the feed" }));
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/);
  });
});
