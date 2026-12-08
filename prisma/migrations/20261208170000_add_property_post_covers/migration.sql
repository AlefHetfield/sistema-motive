CREATE TABLE "property_post_covers" (
    "propertyId" INTEGER NOT NULL,
    "settings" JSONB NOT NULL,
    "updatedById" INTEGER,
    "updatedByName" VARCHAR(160),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "property_post_covers_pkey" PRIMARY KEY ("propertyId"),
    CONSTRAINT "property_post_covers_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
