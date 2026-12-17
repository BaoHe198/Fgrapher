"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Moves focus onto a day grid's roving tab stop (the one day with
 * tabIndex 0) after the render that put it there.
 *
 * A keypress changes which day is the tab stop - sometimes on another month,
 * whose buttons do not exist yet - so focusing in the key handler would land
 * on the old day. The handler calls `requestFocus()` instead, and the day is
 * focused once React has drawn it.
 *
 * `focusOnMount` focuses the tab stop on the first render too: for a
 * calendar that opens in a popup, or one that came back after its month
 * loaded. Left false, a calendar on a page never takes focus by itself.
 */
export function useDayGridFocus<T extends HTMLElement = HTMLDivElement>(
  focusOnMount = false,
) {
  const gridRef = useRef<T>(null);
  const [request, setRequest] = useState(focusOnMount ? 1 : 0);
  useEffect(() => {
    if (request === 0) return;
    gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [request]);
  const requestFocus = useCallback(() => setRequest((n) => n + 1), []);
  return { gridRef, requestFocus };
}
