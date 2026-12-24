-- Lixeira de clientes: excluir só marca o cliente, com a data e quem excluiu. Contratos, simulações e tarefas ficam.
-- AlterTable
ALTER TABLE "public"."clients" ADD COLUMN "excluidoEm" TIMESTAMP(3),
ADD COLUMN "excluidoPor" TEXT;
