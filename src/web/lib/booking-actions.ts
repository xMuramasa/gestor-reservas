import type { ReservationAction } from "@shared/rules.ts";
import { call, client } from "./api.ts";

/** What each action needs besides the booking. A new action in the shared rules does not compile until it is here. */
interface Payloads {
  cancel: { reason?: string };
  finish: object;
  release: object;
  extend: { endsAt: Date; reason?: string; displace?: string[] };
}

export type BookingAction = {
  [Type in ReservationAction]: { type: Type } & Payloads[Type];
}[ReservationAction];

export function sendAction(id: string, action: BookingAction): Promise<unknown> {
  const endpoints = client.reservations[":id"];
  const param = { id };
  switch (action.type) {
    case "cancel":
      return call(endpoints.cancel.$post({ param, json: { reason: action.reason } }));
    case "finish":
      return call(endpoints.finish.$post({ param }));
    case "release":
      return call(endpoints.release.$post({ param }));
    case "extend": {
      const { endsAt, reason, displace } = action;
      return call(
        endpoints.extend.$post({ param, json: { endsAt: endsAt.toISOString(), reason, displace } }),
      );
    }
  }
}
