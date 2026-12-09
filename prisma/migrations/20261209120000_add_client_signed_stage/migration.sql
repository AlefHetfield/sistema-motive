-- Etapa de registro e garantia dos clientes assinados, separada do status para não afetar relatórios.
-- AlterTable
ALTER TABLE "public"."clients" ADD COLUMN "etapaPosAssinatura" TEXT,
ADD COLUMN "etapaPosAssinaturaEm" TIMESTAMP(3);

-- Histórico das mudanças de etapa.
-- AlterTable
ALTER TABLE "public"."activity_logs" ADD COLUMN "etapaAntes" TEXT,
ADD COLUMN "etapaDepois" TEXT;
