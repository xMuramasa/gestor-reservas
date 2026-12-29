import { useState } from "react";
import type { ApiError, Booking } from "@/lib/api.ts";

export interface Displacement {
  affected: Booking[];
  /** The server answered with another list after the first one was confirmed. */
  hasChanged: boolean;
}

/** The confirmation that interrupts a form when its maintenance would affect what others booked. */
export function useDisplacement() {
  const [displacement, setDisplacement] = useState<Displacement | null>(null);
  const clear = () => setDisplacement(null);

  /** Opens or updates the confirmation. With any other conflict there is nothing left to confirm. */
  function readError({ code, conflicts }: ApiError) {
    if (code === "DISPLACEMENT_REQUIRED") {
      setDisplacement((shown) => ({ affected: conflicts, hasChanged: shown !== null }));
    } else if (code === "OVERLAP" || code === "PENDING_RELEASE") clear();
  }

  return { displacement, readError, clear };
}
