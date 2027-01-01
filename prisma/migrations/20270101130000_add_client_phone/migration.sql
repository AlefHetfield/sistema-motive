-- WhatsApp do cliente: só os números, com DDD. Campo novo e opcional.
-- AlterTable
ALTER TABLE "clients" ADD COLUMN "telefone" VARCHAR(11);

-- Quem veio de Interessados já tinha o número lá. As observações ficam como estão.
UPDATE "clients" AS client SET "telefone" = source."phone"
FROM (
    SELECT DISTINCT ON ("clientId") "clientId", "phone" FROM "leads"
    WHERE "clientId" IS NOT NULL AND "phone" IS NOT NULL
    ORDER BY "clientId", "id" DESC
) AS source
WHERE client."id" = source."clientId";
