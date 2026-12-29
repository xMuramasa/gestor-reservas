import { useSyncExternalStore } from "react";

/** The complement of Tailwind's `md`. */
const QUERY = "(max-width: 767.98px)";

function subscribe(onChange: () => void) {
  const media = matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export const useIsPhone = () => useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches);
