import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PostDate from "./PostDate";

const NOW = new Date("2026-12-17T12:00:00.000Z");

describe("PostDate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

  it("is relative under 12 hours", () => {
    const { rerender } = render(<PostDate createdAt={ago(20_000)} />);
    expect(screen.getByText("just now")).toBeInTheDocument();
    rerender(<PostDate createdAt={ago(5 * 60_000)} />);
    expect(screen.getByText("5m ago")).toBeInTheDocument();
    rerender(<PostDate createdAt={ago(3 * 3_600_000)} />);
    expect(screen.getByText("3h ago")).toBeInTheDocument();
  });

  it("is the absolute date from 12 hours on, with the full date in the tooltip either way", () => {
    const created = ago(13 * 3_600_000);
    render(<PostDate createdAt={created} />);
    const full = new Date(created).toLocaleString();
    const time = screen.getByText(full);
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("datetime", created);
    expect(time).toHaveAttribute("title", full);
  });

  it("says edited when there's an update time", () => {
    render(<PostDate createdAt={ago(60_000)} updatedAt={ago(1_000)} />);
    expect(screen.getByText(/edited/)).toBeInTheDocument();
  });
});
