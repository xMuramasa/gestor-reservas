import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { call, client } from "@/lib/api.ts";
import { type Board, toBoard } from "@/lib/board.ts";
import type { TimeRange } from "@/lib/time.ts";

const REFRESH_MS = 5_000;
const TICK_MS = 1_000;

export function useBoard(range: TimeRange) {
  const query = { from: range.startsAt.toISOString(), to: range.endsAt.toISOString() };
  return useQuery({
    queryKey: ["board", query],
    queryFn: async () => toBoard(await call(client.board.$get({ query })), range, Date.now()),
    refetchInterval: REFRESH_MS,
    // The board carries its own window, so the previous one stays coherent while the next one loads.
    placeholderData: keepPreviousData,
  });
}

/** The server's time, moving on between fetches. The device's until the first one arrives. */
export function useServerNow(board: Board | undefined): Date {
  const [deviceNow, setDeviceNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setDeviceNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  if (!board) return new Date(deviceNow);
  // The last tick may be older than the last fetch.
  return new Date(Math.max(deviceNow + board.clockOffset, board.serverNow.getTime()));
}
