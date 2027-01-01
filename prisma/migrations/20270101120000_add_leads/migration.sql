-- Interessados: quem procura imóvel, antes de virar cliente, e o histórico de cada um. Só cria tabelas novas.
-- CreateEnum
CREATE TYPE "LeadStage" AS ENUM ('NEW', 'TALKING', 'VISITING', 'CLOSING', 'WON', 'LOST');

-- CreateTable
CREATE TABLE "leads" (
    "id" SERIAL NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(11),
    "source" VARCHAR(40),
    "propertyTypes" VARCHAR(40)[] DEFAULT ARRAY[]::VARCHAR(40)[],
    "cities" VARCHAR(120)[] DEFAULT ARRAY[]::VARCHAR(120)[],
    "bedrooms" INTEGER,
    "maxPrice" DECIMAL(12,2),
    "details" VARCHAR(2000),
    "income" DECIMAL(12,2),
    "downPayment" DECIMAL(12,2),
    "propertyId" INTEGER,
    "stage" "LeadStage" NOT NULL DEFAULT 'NEW',
    "lostReason" VARCHAR(60),
    "nextContactAt" DATE,
    "lastContactAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "clientId" INTEGER,
    "createdByName" VARCHAR(160) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_events" (
    "id" SERIAL NOT NULL,
    "leadId" INTEGER NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "text" VARCHAR(1000),
    "stage" "LeadStage",
    "userName" VARCHAR(160) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "leads_ownerId_stage_nextContactAt_idx" ON "leads"("ownerId", "stage", "nextContactAt");

-- CreateIndex
CREATE INDEX "leads_propertyId_idx" ON "leads"("propertyId");

-- CreateIndex
CREATE INDEX "leads_clientId_idx" ON "leads"("clientId");

-- CreateIndex
CREATE INDEX "lead_events_leadId_createdAt_idx" ON "lead_events"("leadId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_events" ADD CONSTRAINT "lead_events_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

