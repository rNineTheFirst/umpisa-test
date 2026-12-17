import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import InfiniteList from "./InfiniteList";

type Row = { id: number; name: string };
const rows = (from: number, count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({ id: from + i, name: `Row ${from + i}` }));

function renderList(load: (offset: number, asOf?: string) => Promise<{ items: Row[]; asOf?: string }>) {
  return render(
    <InfiniteList
      load={load}
      getKey={(row: Row) => row.id}
      emptyTitle="Nothing here"
      renderItem={(row, { remove }) => (
        <div>
          {row.name}
          <button onClick={remove}>Remove {row.id}</button>
        </div>
      )}
    />,
  );
}

describe("InfiniteList", () => {
  it("shows the empty text when the first page is empty", async () => {
    renderList(vi.fn(async () => ({ items: [] })));
    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
  });

  it("loads the next page from the current length, passing back the first page's asOf", async () => {
    const load = vi.fn(async (offset: number) =>
      offset === 0 ? { items: rows(1, 20), asOf: "T0" } : { items: rows(21, 5), asOf: "T1" },
    );
    renderList(load);
    // jsdom has no layout, so the end of the first page is in view at once.
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Row 25")).toBeInTheDocument();
    expect(load).toHaveBeenNthCalledWith(1, 0, undefined);
    expect(load).toHaveBeenNthCalledWith(2, 20, "T0");
  });

  it("stops asking once a page comes back short", async () => {
    const load = vi.fn(async () => ({ items: rows(1, 3) }));
    renderList(load);
    expect(await screen.findByText("Row 3")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("shows the API's error instead of looping", async () => {
    const load = vi.fn(async () => {
      throw new Error("Network down");
    });
    renderList(load);
    expect(await screen.findByText("Network down")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("removes a row when asked (after a delete)", async () => {
    renderList(vi.fn(async () => ({ items: rows(1, 2) })));
    (await screen.findByRole("button", { name: "Remove 1" })).click();
    await waitFor(() => expect(screen.queryByText("Row 1")).not.toBeInTheDocument());
    expect(screen.getByText("Row 2")).toBeInTheDocument();
  });
});
