import { useSyncExternalStore } from "react";
import { formatView, parseView, type View } from "@/lib/view.ts";

function subscribe(onChange: () => void) {
  addEventListener("hashchange", onChange);
  return () => removeEventListener("hashchange", onChange);
}

export const useView = (): View => parseView(useSyncExternalStore(subscribe, () => location.hash));

export function goTo(view: View): void {
  location.hash = formatView(view);
}
