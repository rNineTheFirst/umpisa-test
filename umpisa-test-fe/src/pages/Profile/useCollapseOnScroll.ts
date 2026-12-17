import { useLayoutEffect, type RefObject } from "react";

/**
 * Collapses a sticky banner as the page scrolls, following the scroll
 * position rather than playing one animation.
 *
 * It sets on the banner:
 * - `--p`: collapse progress, 0 (expanded) to 1 (collapsed). It starts when
 *   the banner reaches the top of the window (where `sentinel`, an empty
 *   element right above it, is) and ends after scrolling as far as the
 *   banner shrinks.
 * - `data-collapsing` while `--p` is above 0.
 * - `margin-bottom`: what the banner has lost in height, so the page below
 *   doesn't move up while it shrinks, and the page keeps its length.
 * - `--ump-banner-height` on its parent: the banner's height now, so things
 *   below it (the profile's tabs) can stick right under it.
 * And on each `[data-collapse]` part inside it, `--h`: the natural height of
 * its first child, which the styles shrink to 0 as `--p` goes to 1.
 *
 * `key` re-runs it when the banner's content changes (another profile).
 */
export function useCollapseOnScroll(
  bannerRef: RefObject<HTMLElement | null>,
  sentinelRef: RefObject<HTMLElement | null>,
  key: unknown,
) {
  useLayoutEffect(() => {
    const banner = bannerRef.current;
    const sentinel = sentinelRef.current;
    if (!banner || !sentinel) return;

    const parts = Array.from(banner.querySelectorAll<HTMLElement>("[data-collapse]"));
    let expanded = 0; // banner height at --p 0
    let distance = 0; // how much it shrinks: expanded height minus collapsed height
    let frame = 0;

    const apply = (progress: number) => {
      banner.style.setProperty("--p", String(progress));
      banner.toggleAttribute("data-collapsing", progress > 0);
      // Reading the height here makes the browser lay out once per frame.
      const height = banner.offsetHeight;
      banner.style.marginBottom = `${expanded - height}px`;
      banner.parentElement?.style.setProperty("--ump-banner-height", `${height}px`);
    };

    const update = () => {
      frame = 0;
      const start = sentinel.getBoundingClientRect().top + window.scrollY;
      const progress = distance > 0 ? (window.scrollY - start) / distance : 0;
      apply(Math.min(1, Math.max(0, progress)));
    };

    const measure = () => {
      for (const part of parts) {
        const content = part.firstElementChild as HTMLElement | null;
        part.style.setProperty("--h", `${content?.offsetHeight ?? 0}px`);
      }
      banner.style.setProperty("--p", "1");
      const collapsed = banner.offsetHeight;
      banner.style.setProperty("--p", "0");
      expanded = banner.offsetHeight;
      distance = expanded - collapsed;
      update();
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    // Text rewraps when the width changes, which changes the parts' heights.
    const observer = new ResizeObserver(measure);
    for (const part of parts) {
      if (part.firstElementChild) observer.observe(part.firstElementChild);
    }
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      banner.parentElement?.style.removeProperty("--ump-banner-height");
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [bannerRef, sentinelRef, key]);
}
