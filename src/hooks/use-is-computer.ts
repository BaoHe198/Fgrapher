"use client";

import { useSyncExternalStore } from "react";

// A computer: a window wide enough for the desktop header, driven by a
// mouse. A tablet held sideways is as wide, but is used like a phone.
const COMPUTER_QUERY =
  "(min-width: 768px) and (hover: hover) and (pointer: fine)";

function subscribe(callback: () => void) {
  const query = window.matchMedia(COMPUTER_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

/** False during server rendering, so the first HTML is the phone's. */
export function useIsComputer() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COMPUTER_QUERY).matches,
    () => false,
  );
}
