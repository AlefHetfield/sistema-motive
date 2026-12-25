-- Ordem e escolha das fotos do anúncio de cada imóvel, feitas no editor de fotos. Sem registro: ordem da pasta.
CREATE TABLE "property_photo_selections" (
    "propertyId" INTEGER NOT NULL,
    "photos" JSONB NOT NULL,
    "updatedById" INTEGER,
    "updatedByName" VARCHAR(160),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_photo_selections_pkey" PRIMARY KEY ("propertyId")
);

ALTER TABLE "property_photo_selections" ADD CONSTRAINT "property_photo_selections_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
