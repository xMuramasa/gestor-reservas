import { call, client } from "./api.ts";

export type BookingAction =
  | { type: "cancel"; reason?: string }
  | { type: "finish" }
  | { type: "release" }
  | { type: "extend"; endsAt: Date; reason?: string; displace?: string[] };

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
