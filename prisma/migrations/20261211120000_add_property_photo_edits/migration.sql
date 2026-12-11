CREATE TABLE "property_photo_edits" (
    "propertyId" INTEGER NOT NULL,
    "driveFileId" VARCHAR(200) NOT NULL,
    "analysis" JSONB NOT NULL,
    "settings" JSONB,
    "grade" VARCHAR(8) NOT NULL,
    "reasons" TEXT[],
    "updatedById" INTEGER,
    "updatedByName" VARCHAR(160),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "property_photo_edits_pkey" PRIMARY KEY ("propertyId","driveFileId"),
    CONSTRAINT "property_photo_edits_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "property_photo_edits_grade_idx" ON "property_photo_edits"("grade");
