-- Allow guest (unauthenticated) orders while keeping strong idempotency via requester_key
ALTER TABLE "orders" ALTER COLUMN "user_id" DROP NOT NULL;
ALTER TABLE "orders" ADD COLUMN "requester_key" VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE "orders" ADD COLUMN "guest_access_token" VARCHAR(120);

UPDATE "orders" SET "requester_key" = 'user:' || "user_id"::text WHERE "user_id" IS NOT NULL AND "requester_key" = '';

DROP INDEX IF EXISTS "orders_user_id_idempotency_key_key";
CREATE UNIQUE INDEX "orders_requester_key_idempotency_key_key" ON "orders"("requester_key", "idempotency_key");
CREATE INDEX "orders_receiver_phone_created_at_idx" ON "orders"("receiver_phone", "created_at" DESC);

ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_user_id_fkey";
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
