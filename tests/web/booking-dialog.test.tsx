import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BookingDialog } from "@/booking/booking-dialog.tsx";
import type { Booking } from "@/lib/api.ts";
import { type BookingDraft, draftAt } from "@/lib/booking-draft.ts";
import { at, booking, fakeApi, ITEM_ID, item, NOW, refuse, renderWithQueries, reply } from "./helpers.tsx";

function open(draft: Partial<BookingDraft> = {}, bookings: Booking[] = [], now = NOW) {
  const onBooked = vi.fn();
  renderWithQueries(
    <BookingDialog
      board={{
        window: { startsAt: at("00:00"), endsAt: at("00:00", 30) },
        items: [item({ bookings })],
        serverNow: NOW,
        clockOffset: 0,
      }}
      now={now}
      initialDraft={{ ...draftAt(ITEM_ID, NOW, NOW), ...draft }}
      onClose={vi.fn()}
      onBooked={onBooked}
    />,
  );
  return { user: userEvent.setup(), onBooked };
}

const submitButton = () => screen.getByRole("button", { name: "Reservar" });

describe("booking dialog", () => {
  it("sends no start for a booking from now, and shows every field of the item", async () => {
    const created = booking(NOW, at("11:45"));
    const sent = fakeApi(() => reply(201, created));
    const { user, onBooked } = open();
    expect(screen.getByRole("option", { name: "MacBook Pro 14 (MBP-0141, Plata)" })).toBeInTheDocument();
    expect(screen.getByText("32 GB")).toBeInTheDocument();

    await user.click(submitButton());
    await waitFor(() => expect(onBooked).toHaveBeenCalled());
    expect(sent[0]?.body).toEqual({
      resourceId: ITEM_ID,
      kind: "USAGE",
      startsAt: null,
      endsAt: at("11:45").toISOString(),
    });
    expect(onBooked.mock.calls[0]?.[1]).toBe(
      "Reserva creada: MacBook Pro 14 (MBP-0141), mar 29 dic, 10:40 a 11:45",
    );
  });

  it("requires a reason for maintenance", async () => {
    const sent = fakeApi(() => reply(201, booking(NOW, at("11:45"))));
    const { user } = open();
    await user.click(screen.getByRole("radio", { name: "Mantención" }));
    await user.click(screen.getByRole("button", { name: "Programar mantención" }));

    const reason = screen.getByRole("textbox", { name: "Motivo (obligatorio)" });
    expect(screen.getByText("Escribe el motivo de la mantención.")).toBeInTheDocument();
    expect(reason).toHaveFocus();
    expect(sent).toHaveLength(0);

    await user.type(reason, "Cambio de batería");
    await user.click(screen.getByRole("button", { name: "Programar mantención" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({ kind: "MAINTENANCE", reason: "Cambio de batería" });
  });

  it("shows who has the item and offers the next free slot", async () => {
    const taken = booking(at("11:00"), at("13:00"));
    fakeApi(() => refuse(409, "OVERLAP", { conflicts: [taken] }));
    const { user } = open({ fromNow: false, startsAt: at("11:30"), endsAt: at("12:30") });
    await user.click(submitButton());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "camila tomó MacBook Pro 14 (MBP-0141) primero: mar 29 dic, 11:00 a 13:00.",
    );
    await user.click(within(alert).getByRole("button", { name: "Usar 13:00 a 14:00" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Hora de inicio" })).toHaveValue("13:00");
    expect(screen.getByRole("combobox", { name: "Hora de término" })).toHaveValue("14:00");
  });

  it("explains an overlap that comes without conflicts", async () => {
    fakeApi(() => refuse(409, "OVERLAP", { conflicts: [] }));
    const { user } = open();
    await user.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Alguien acaba de reservar");
  });

  it("repeats the key on a retry and changes it after an edit", async () => {
    const sent = fakeApi(() => "network-failure");
    const { user } = open();
    await user.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos conectarnos");
    await user.click(submitButton());
    await waitFor(() => expect(sent).toHaveLength(2));
    await waitFor(() => expect(submitButton()).toBeEnabled());

    await user.selectOptions(screen.getByRole("combobox", { name: "Hora de término" }), "12:00");
    await user.click(submitButton());
    await waitFor(() => expect(sent).toHaveLength(3));

    const [first, retry, edited] = sent.map((request) => request.key);
    expect(first).toBeTruthy();
    expect(retry).toBe(first);
    expect(edited).toBeTruthy();
    expect(edited).not.toBe(first);
  });

  it("displaces exactly the bookings on screen, and asks again when the list changes", async () => {
    const running = booking(at("10:00"), at("11:30"));
    const later = booking(at("12:00"), at("13:00"), { user: { username: "benjamin" } });
    const maintenance = booking(at("11:00"), at("13:00"), { kind: "MAINTENANCE" });
    const answers = [
      refuse(409, "DISPLACEMENT_REQUIRED", { conflicts: [running] }),
      refuse(409, "DISPLACEMENT_REQUIRED", { conflicts: [running, later] }),
      reply(201, maintenance),
    ];
    const sent = fakeApi(() => answers.shift() ?? "network-failure");
    const { user, onBooked } = open({
      kind: "MAINTENANCE",
      fromNow: false,
      startsAt: at("11:00"),
      endsAt: at("13:00"),
      reason: "Pantalla rota",
    });
    await user.click(screen.getByRole("button", { name: "Programar mantención" }));

    await user.click(await screen.findByRole("button", { name: "Interrumpir 1 reserva y confirmar" }));
    expect(await screen.findByText(/La lista cambió/)).toBeInTheDocument();
    const [first, second] = screen.getAllByRole("listitem");
    expect(first).toHaveTextContent("Termina 11:00");
    expect(second).toHaveTextContent("Se cancela");

    await user.click(screen.getByRole("button", { name: "Interrumpir 2 reservas y confirmar" }));
    await waitFor(() => expect(onBooked).toHaveBeenCalled());
    expect(sent.map((request) => (request.body as { displace?: string[] }).displace)).toEqual([
      undefined,
      [running.id],
      [running.id, later.id],
    ]);
  });

  it("says a booking from earlier in this minute is shortened, as the server will do", async () => {
    const [started, now] = [new Date(NOW.getTime() + 5_000), new Date(NOW.getTime() + 35_000)];
    fakeApi(() => refuse(409, "DISPLACEMENT_REQUIRED", { conflicts: [booking(started, at("12:00"))] }));
    const { user } = open({ kind: "MAINTENANCE", reason: "Pantalla rota" }, [], now);
    await user.click(screen.getByRole("button", { name: "Programar mantención" }));
    expect(await screen.findByRole("listitem")).toHaveTextContent("Termina 10:40");
  });
});
