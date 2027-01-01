-- Quanto o imóvel custava antes de baixar de preço, e quando baixou. Só colunas novas e opcionais.
-- AlterTable
ALTER TABLE "properties" ADD COLUMN     "previousPrice" DOUBLE PRECISION,
ADD COLUMN     "priceDroppedAt" TIMESTAMP(3);
