import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { Alert, EmptyState, Skeleton } from "@rnine/ninesync";
import { getErrorMessage } from "../../modules/common/helpers";
import "./InfiniteList.scss";

/** Rows rendered beyond the visible ones, and how many unseen rows are left when the next page loads. */
const BUFFER = 5;
const PAGE_SIZE = 20;

export interface ListPage<T> {
  items: T[];
  /** The first page's time, passed back to later pages so new rows don't shift them. */
  asOf?: string;
}

/**
 * An infinite list that only renders the rows near the window's view
 * (@tanstack/react-virtual, window scrolling): the feed and the profile tabs.
 * Pages of 20 load as you near the end. `load` must keep the same identity
 * (useCallback); give the list a new `key` to start over.
 */
function InfiniteList<T>({
  load,
  getKey,
  renderItem,
  emptyTitle,
  estimateSize = 160,
}: {
  load: (offset: number, asOf?: string) => Promise<ListPage<T>>;
  getKey: (item: T) => string | number;
  /** `remove` takes the row out of the list (after a delete); `replace` swaps in a newer copy of it. */
  renderItem: (item: T, actions: { remove: () => void; replace: (next: T) => void }) => ReactNode;
  emptyTitle: string;
  estimateSize?: number;
}) {
  // The React Compiler (vite.config.ts) would cache what's read from the virtualizer, which changes
  // inside one object (the list's height stayed 0); this opts the component out.
  "use no memo";

  const [items, setItems] = useState<T[]>([]);
  const [asOf, setAsOf] = useState<string>();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();
  const loadingRef = useRef(false);

  // Where the list starts on the page (the virtualizer counts from the window's top).
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      if (listRef.current) setScrollMargin(listRef.current.getBoundingClientRect().top + window.scrollY);
    };
    measure();
    const observer = new ResizeObserver(measure); // content above (the composer) can grow and shrink
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => estimateSize,
    overscan: BUFFER,
    scrollMargin,
    getItemKey: (index) => getKey(items[index]),
  });
  const rows = virtualizer.getVirtualItems();
  const lastIndex = rows.length > 0 ? rows[rows.length - 1].index : -1;

  // The first page, and the next one when only BUFFER unseen rows are left.
  // (A deleted row leaves the API's list too, so items.length stays the right offset.)
  const wantMore = !error && !done && (items.length === 0 || lastIndex >= items.length - 1 - BUFFER);
  useEffect(() => {
    if (!wantMore || loadingRef.current) return;
    loadingRef.current = true;
    load(items.length, asOf)
      .then((page) => {
        if (page.asOf) setAsOf(page.asOf);
        setItems((current) => [...current, ...page.items]);
        if (page.items.length < PAGE_SIZE) setDone(true);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => {
        loadingRef.current = false;
      });
  }, [wantMore, load, items.length, asOf]);

  const remove = (key: string | number) => setItems((current) => current.filter((item) => getKey(item) !== key));
  const replace = (key: string | number, next: T) =>
    setItems((current) => current.map((item) => (getKey(item) === key ? next : item)));

  return (
    <>
      {error && <Alert tone="danger" title={error} onDismiss={() => setError(undefined)} />}
      {done && items.length === 0 && <EmptyState title={emptyTitle} />}
      <div ref={listRef} style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {rows.map((row) => {
          const item = items[row.index];
          return (
            <div
              key={row.key}
              data-index={row.index}
              ref={virtualizer.measureElement}
              className="ump-infinite-list__row"
              style={{ transform: `translateY(${row.start - virtualizer.options.scrollMargin}px)` }}
            >
              {renderItem(item, {
                remove: () => remove(getKey(item)),
                replace: (next) => replace(getKey(item), next),
              })}
            </div>
          );
        })}
      </div>
      {/* While more pages exist, the end of the list is a placeholder for the next one. */}
      {!done && !error && (
        <div aria-busy="true">
          <Skeleton />
        </div>
      )}
    </>
  );
}

export default InfiniteList;
