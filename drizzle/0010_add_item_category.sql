CREATE TYPE "public"."item_category" AS ENUM('Tires & Rims', 'Engine & Fluids', 'Brake Parts', 'Shop Consumables', 'Office Supplies', 'Safety & Sanitation', 'Other Operational Supplies');--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "category" "item_category" DEFAULT 'Other Operational Supplies' NOT NULL;
--> statement-breakpoint
UPDATE "items"
SET "category" = CASE
  WHEN "item_code" LIKE 'TIRE-%'
    OR "item_code" LIKE 'RIM-%'
    OR "item_code" LIKE 'VALVE-%'
    OR "item_code" LIKE 'WEIGHT-%'
    OR "item_code" LIKE 'LUG-%' THEN 'Tires & Rims'
  WHEN "item_code" LIKE 'OIL-%'
    OR "item_code" LIKE 'COOLANT-%'
    OR "item_code" LIKE 'FLUID-%' THEN 'Engine & Fluids'
  WHEN "item_code" LIKE 'BRAKE-%' THEN 'Brake Parts'
  WHEN "item_code" LIKE 'OFFICE-%' THEN 'Office Supplies'
  WHEN "item_code" LIKE 'GLOVE-%'
    OR "item_code" LIKE 'SANITATION-%' THEN 'Safety & Sanitation'
  WHEN "item_code" LIKE 'CLEAN-%'
    OR "item_code" LIKE 'SHOP-%' THEN 'Shop Consumables'
  ELSE 'Other Operational Supplies'
END::"public"."item_category";
