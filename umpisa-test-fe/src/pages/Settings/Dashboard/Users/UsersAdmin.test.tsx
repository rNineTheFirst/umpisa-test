import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as usersApi from "../../../../modules/users/api";
import { makeUser, renderApp } from "../../../../test/utils";
import UsersAdmin from "./UsersAdmin";

const ALL = Array.from({ length: 12 }, (_, i) => ({
  id: i + 100,
  username: `user${i + 1}`,
  displayName: `User ${i + 1}`,
  role: "USER" as const,
  userStatus: "NORMAL" as const,
}));

function setup() {
  const list = vi.spyOn(usersApi, "listUsers").mockImplementation(async ({ page, pageSize }) => ({
    items: ALL.slice((page - 1) * pageSize, page * pageSize),
    total: ALL.length,
  }));
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderApp(<UsersAdmin />, { user: makeUser({ role: "ADMIN" }) });
  return { list, user };
}

async function openPageTwo(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText("user1");
  await user.selectOptions(screen.getByRole("combobox", { name: /rows/i }), "10");
  await user.click(screen.getByRole("button", { name: /next/i }));
  await screen.findByText("user11");
}

const pagesAsked = (list: { mock: { calls: Array<[{ page: number }]> } }) => list.mock.calls.map(([p]) => p.page);

describe("UsersAdmin paging and search", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("stays on page 2 when the page is changed within the debounce window of opening", async () => {
    const { list, user } = setup();
    await openPageTwo(user);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByText("user11")).toBeInTheDocument();
    expect(pagesAsked(list).at(-1)).toBe(2);
    expect(pagesAsked(list).filter((p) => p === 1).length).toBeLessThanOrEqual(2); // initial + the Rows change
  });

  it("goes back to page 1 when a new search is applied", async () => {
    const { list, user } = setup();
    await openPageTwo(user);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    await user.type(screen.getByLabelText("Search"), "user");
    await act(() => vi.advanceTimersByTimeAsync(400));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: "user", page: 1, pageSize: 10 }));
    expect(await screen.findByText("user1")).toBeInTheDocument();
  });

  it("keeps the page when the search text is typed and then restored", async () => {
    const { list, user } = setup();
    await openPageTwo(user);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    const calls = list.mock.calls.length;
    const box = screen.getByLabelText("Search");
    await user.type(box, "x");
    await user.clear(box);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(list.mock.calls.length).toBe(calls);
    expect(screen.getByText("user11")).toBeInTheDocument();
  });
});
