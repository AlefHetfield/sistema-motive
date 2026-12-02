-- Acelera o histórico do cliente e o cálculo de "há quanto tempo no status" da lista de clientes.
-- CreateIndex
CREATE INDEX "activity_logs_clientId_createdAt_idx" ON "public"."activity_logs"("clientId", "createdAt" DESC);
