import type { Kind, Viewer } from "@shared/rules.ts";
import type { Db } from "../src/server/db.ts";
import { recordReservation } from "../src/server/log.ts";

const HOUR = 3_600_000;

/** A board that shows every state at first sight, around the moment it starts. */
export async function seedDemo(db: Db) {
  const person = (username: string) =>
    db.user.upsert({ where: { username }, create: { username }, update: {} });
  const [admin, camila, diego] = [await person("admin"), await person("camila"), await person("diego")];

  const item = async (name: string, category: string, fields: Record<string, string>) => {
    const metadata = Object.entries(fields).map(([label, value]) => ({ label, value }));
    return (await db.resource.create({ data: { name, category, metadata } })).id;
  };
  // Two laptops share a name on purpose: their fields are what tells them apart.
  await item("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0141", Color: "Plata" });
  await item("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0142", Color: "Negro espacial" });
  const thinkpad = await item("ThinkPad X1", "Laptops", { "N.º de serie": "TPX-2207", Color: "Negro" });
  const pixel = await item("Pixel 11", "Dispositivos", { Etiqueta: "AND-03", Color: "Verde" });
  const truck = await item("Camioneta Hilux", "Vehículos", {
    Patente: "PRBA-10",
    Color: "Blanco",
    "Marca y modelo": "Toyota Hilux",
  });
  const room = await item("Sala Andes", "Salas", {
    Ubicación: "Piso 3, lado norte",
    Capacidad: "8 personas",
  });

  const thisHour = Math.floor(Date.now() / HOUR) * HOUR;
  const reserve = async (
    resourceId: string,
    owner: Viewer,
    kind: Kind,
    [from, to]: [number, number],
    reason: string,
  ) => {
    const range = { startsAt: new Date(thisHour + from * HOUR), endsAt: new Date(thisHour + to * HOUR) };
    const idempotencyKey = `demo-${resourceId}-${from}`;
    const reservation = await db.reservation.create({
      data: { ...range, resourceId, userId: owner.id, kind, reason, idempotencyKey, requestHash: "demo" },
    });
    await recordReservation(db, "RESERVATION_CREATED", owner, reservation, reason);
  };
  await reserve(thinkpad, camila, "USAGE", [-1, 2], "Pruebas de la versión 2.4");
  await reserve(thinkpad, diego, "USAGE", [2, 4], "Capacitación");
  await reserve(pixel, admin, "MAINTENANCE", [-4, -1], "Actualización del sistema");
  await reserve(truck, admin, "MAINTENANCE", [-1, 3], "Cambio de aceite");
  await reserve(truck, diego, "USAGE", [5, 29], "Traslado a Valparaíso");
  await reserve(room, camila, "USAGE", [1, 2], "Reunión de equipo");
  await reserve(room, diego, "USAGE", [2, 3], "Entrevista");
}
