import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ReactionPicker from "./ReactionPicker";

// Emojis in the open picker are clicked with fireEvent: user-event's pointer
// moves send pointerout without a relatedTarget, which React reads as leaving
// the picker (so it closes). Browsers set relatedTarget; hovering is tested on its own.
function setup(props: Partial<Parameters<typeof ReactionPicker>[0]> = {}) {
  const onReact = vi.fn();
  const onShowReactors = vi.fn();
  render(
    <ReactionPicker
      counts={{ LIKE: 2, HEART: 1 }}
      mine={null}
      onReact={onReact}
      onShowReactors={onShowReactors}
      label="post"
      {...props}
    />,
  );
  return { onReact, onShowReactors, user: userEvent.setup() };
}

describe("ReactionPicker", () => {
  it("shows each emoji that has reactions, with its count, and opens who reacted", async () => {
    const { onShowReactors, user } = setup();
    const counts = screen.getByRole("button", { name: "3 reactions. Show who reacted" });
    expect(counts).toHaveTextContent("👍 2");
    expect(counts).toHaveTextContent("❤️ 1");
    await user.click(counts);
    expect(onShowReactors).toHaveBeenCalled();
  });

  it("opens the picker with all six on click, reacts, and closes", async () => {
    const { onReact, user } = setup();
    await user.click(screen.getByRole("button", { name: "React to this post" }));
    const picker = screen.getByRole("group", { name: "Reactions for this post" });
    expect(picker.querySelectorAll("button")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Clap" }));
    expect(onReact).toHaveBeenCalledWith("CLAP");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("picking your own reaction again removes it", async () => {
    const { onReact, user } = setup({ mine: "HEART" });
    await user.click(screen.getByRole("button", { name: /Your reaction: Heart/ }));
    expect(screen.getByRole("button", { name: "Heart" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Heart" }));
    expect(onReact).toHaveBeenCalledWith(null);
  });

  it("opens on mouse hover and closes when the mouse leaves", async () => {
    const { user } = setup();
    await user.hover(screen.getByRole("button", { name: "React to this post" }));
    expect(screen.getByRole("group")).toBeInTheDocument();
    await user.unhover(screen.getByRole("button", { name: "React to this post" }));
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("opens from the keyboard and closes with Escape", async () => {
    const { user } = setup();
    screen.getByRole("button", { name: "React to this post" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("group")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("only shows the counts when the viewer can't react (logged out or TEMP)", () => {
    setup({ onReact: undefined });
    expect(screen.queryByRole("button", { name: /React to/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Show who reacted/ })).toBeInTheDocument();
  });

  it("shows no counts button when there are no reactions", () => {
    setup({ counts: {} });
    expect(screen.queryByRole("button", { name: /Show who reacted/ })).not.toBeInTheDocument();
  });
});
