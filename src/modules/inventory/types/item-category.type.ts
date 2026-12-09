/** Categories for grouping the mixed operational inventory catalog. */
export const itemCategories = [
  "Tires & Rims",
  "Engine & Fluids",
  "Brake Parts",
  "Shop Consumables",
  "Office Supplies",
  "Safety & Sanitation",
  "Other Operational Supplies",
] as const;

export type ItemCategory = (typeof itemCategories)[number];
