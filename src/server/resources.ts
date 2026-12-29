import type { Viewer } from "@shared/rules.ts";
import type { CreateResource } from "@shared/schemas.ts";
import type { Db } from "./db.ts";

export const createResource = (db: Db, actor: Viewer, input: CreateResource) =>
  db.$transaction(async (tx) => {
    const resource = await tx.resource.create({ data: input });
    await tx.logEntry.create({
      data: { action: "RESOURCE_CREATED", actorId: actor.id, resourceId: resource.id },
    });
    return resource;
  });
