import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { App } from "@/app.tsx";
import { fakeApi, item, refuse, reply } from "./helpers.tsx";

const { bookings: _, ...resource } = item();
const board = () => ({ now: new Date(), resources: [{ ...resource, reservations: [], next: null }] });
const signedOut = refuse(401, "UNAUTHENTICATED");

describe("login", () => {
  it("offers to create an unknown user, and goes in", async () => {
    let isSignedIn = false;
    const sent = fakeApi(({ method, path }) => {
      if (path === "/api/session") return refuse(404, "USER_NOT_FOUND");
      if (path === "/api/users") {
        isSignedIn = true;
        return reply(201, { id: "tomas-id", username: "tomas", role: "USER" });
      }
      if (!isSignedIn) return signedOut;
      expect([method, path]).toEqual(["GET", "/api/board"]);
      return reply(200, board());
    });
    const user = userEvent.setup();
    render(<App />);

    const username = await screen.findByLabelText("Usuario");
    await user.type(username, "x y");
    await user.click(screen.getByRole("button", { name: "Ingresar" }));
    expect(screen.getByText(/Escribe un usuario de 2 a 30/)).toBeInTheDocument();

    await user.clear(username);
    await user.type(username, "Tomas");
    await user.click(screen.getByRole("button", { name: "Ingresar" }));
    await user.click(await screen.findByRole("button", { name: "Crear “tomas” e ingresar" }));

    expect(await screen.findByText("MBP-0141 · Plata")).toBeInTheDocument();
    expect(sent.find((request) => request.path === "/api/users")?.body).toEqual({ username: "tomas" });
    expect(screen.queryByRole("link", { name: "Registro" })).not.toBeInTheDocument();
    expect(screen.queryByText("Administrador")).not.toBeInTheDocument();
  });
});

describe("phone", () => {
  it("shows a card per item and books its next free slot", async () => {
    vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: true }));
    fakeApi(({ path }) =>
      reply(200, path === "/api/me" ? { id: "camila-id", username: "camila", role: "USER" } : board()),
    );
    const user = userEvent.setup();
    render(<App />);
    const card = await screen.findByRole("article", { name: "MacBook Pro 14 (MBP-0141)" });
    expect(card).toHaveTextContent("Sin próximas reservas");

    await user.click(within(card).getByRole("button", { name: /^Reservar/ }));
    expect(screen.getByRole("combobox", { name: "Ítem" })).toHaveValue(resource.id);
    expect(screen.getByRole("checkbox", { name: /Desde ahora/ })).toBeChecked();
  });
});

describe("session", () => {
  it("goes back to the login when any request answers 401", async () => {
    let isExpired = false;
    fakeApi(({ path }) => {
      if (isExpired) return signedOut;
      return path === "/api/me"
        ? reply(200, { id: "admin-id", username: "admin", role: "ADMIN" })
        : reply(200, board());
    });
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole("link", { name: "Registro" })).toBeInTheDocument();
    await screen.findByText("MBP-0141 · Plata");

    isExpired = true;
    await user.click(screen.getByRole("button", { name: "Día siguiente" }));
    await waitFor(() => expect(screen.getByLabelText("Usuario")).toBeInTheDocument());
  });
});
