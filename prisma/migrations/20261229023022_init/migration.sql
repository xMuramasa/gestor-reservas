-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "ReservationKind" AS ENUM ('USAGE', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LogAction" AS ENUM ('USER_CREATED', 'RESOURCE_CREATED', 'RESERVATION_CREATED', 'RESERVATION_REJECTED', 'RESERVATION_CANCELLED', 'RESERVATION_FINISHED', 'RESERVATION_DISPLACED', 'MAINTENANCE_EXTENDED', 'MAINTENANCE_RELEASED');

-- CreateTable
CREATE TABLE "app_user" (
    "id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "resource" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation" (
    "id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "ReservationKind" NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "reason" TEXT,
    "close_reason" TEXT,
    "released_at" TIMESTAMPTZ(3),
    "idempotency_key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "log_entry" (
    "id" UUID NOT NULL,
    "action" "LogAction" NOT NULL,
    "actor_id" UUID NOT NULL,
    "resource_id" UUID,
    "reservation_id" UUID,
    "starts_at" TIMESTAMPTZ(3),
    "ends_at" TIMESTAMPTZ(3),
    "detail" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "log_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_user_username_key" ON "app_user"("username");

-- CreateIndex
CREATE INDEX "session_user_id_idx" ON "session"("user_id");

-- CreateIndex
CREATE INDEX "reservation_resource_id_starts_at_idx" ON "reservation"("resource_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "reservation_user_id_idempotency_key_key" ON "reservation"("user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "log_entry_created_at_idx" ON "log_entry"("created_at");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "log_entry" ADD CONSTRAINT "log_entry_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "log_entry" ADD CONSTRAINT "log_entry_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "log_entry" ADD CONSTRAINT "log_entry_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Written by hand from here on: Prisma's schema language cannot express any of this.

-- Lets a GiST index combine equality on a uuid with overlap on a range.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Zero double booking. Half-open ranges, so 10:00-11:00 and 11:00-12:00 can follow each other.
ALTER TABLE "reservation"
  ADD CONSTRAINT "reservation_no_overlap"
  EXCLUDE USING gist ("resource_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("status" = 'ACTIVE');

ALTER TABLE "reservation"
  ADD CONSTRAINT "reservation_range_valid" CHECK ("ends_at" > "starts_at"),
  ADD CONSTRAINT "reservation_maintenance_has_reason"
    CHECK ("kind" <> 'MAINTENANCE' OR coalesce(btrim("reason"), '') <> ''),
  ADD CONSTRAINT "reservation_only_maintenance_is_released"
    CHECK ("released_at" IS NULL OR "kind" = 'MAINTENANCE');

ALTER TABLE "resource"
  ADD CONSTRAINT "resource_metadata_is_list" CHECK (jsonb_typeof("metadata") = 'array');

-- The API connects as gestor_app, never as the owner. scripts/setup-db.ts gives it a password.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gestor_app') THEN CREATE ROLE gestor_app NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO gestor_app;
GRANT SELECT, INSERT ON "app_user" TO gestor_app;
GRANT SELECT, INSERT, DELETE ON "session" TO gestor_app;
-- Taking a row lock requires UPDATE on some column.
GRANT SELECT, INSERT, UPDATE ("name") ON "resource" TO gestor_app;
-- Never the ids: a change would cascade through the foreign keys into log entries.
GRANT SELECT, INSERT, UPDATE ("status", "ends_at", "close_reason", "released_at") ON "reservation" TO gestor_app;
-- Append-only: no UPDATE or DELETE.
GRANT SELECT, INSERT ON "log_entry" TO gestor_app;
