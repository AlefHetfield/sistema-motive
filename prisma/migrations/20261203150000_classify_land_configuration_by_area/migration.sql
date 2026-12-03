-- Casas e sobrados passam a ter a configuração do terreno calculada pela metragem do terreno:
-- até 125 m² = Meio, abaixo de 250 m² = Intermediário, 250 m² ou mais = Inteiro.
-- Imóveis sem metragem do terreno mantêm o que já estava (escolha manual ou "Não informado").
UPDATE "properties"
SET "landConfiguration" = CASE
    WHEN "landArea" <= 125 THEN 'Meio'
    WHEN "landArea" < 250 THEN 'Intermediário'
    ELSE 'Inteiro'
  END
WHERE "propertyType" IN ('Casa', 'Sobrado')
  AND "landArea" > 0;
