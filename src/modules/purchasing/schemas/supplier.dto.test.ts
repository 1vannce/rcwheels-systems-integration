import { describe, expect, it } from "vitest";

import { CreateSupplierDto, UpdateSupplierDto } from "./supplier.dto";

describe("supplier DTO schemas", () => {
  it("trims fields and converts blank optional values to null on create", () => {
    const parsed = CreateSupplierDto.parse({
      supplierName: "  Mandaue Tire Corp  ",
      contactPerson: "  ",
      contactDetails: "  sales@mandaue.test  ",
      address: "",
    });

    expect(parsed).toEqual({
      supplierName: "Mandaue Tire Corp",
      contactPerson: null,
      contactDetails: "sales@mandaue.test",
      address: null,
    });
  });

  it("rejects short or overly long supplier names", () => {
    expect(
      CreateSupplierDto.safeParse({ supplierName: "A" }).success,
    ).toBe(false);
    expect(
      CreateSupplierDto.safeParse({ supplierName: "x".repeat(121) }).success,
    ).toBe(false);
  });

  it("requires a positive integer supplierId on update", () => {
    expect(
      UpdateSupplierDto.safeParse({
        supplierId: "0",
        supplierName: "Sugbo Tire Trading",
      }).success,
    ).toBe(false);

    const parsed = UpdateSupplierDto.parse({
      supplierId: "3",
      supplierName: "Sugbo Tire Trading",
      contactPerson: "Elena Ramos",
    });

    expect(parsed).toEqual({
      supplierId: 3,
      supplierName: "Sugbo Tire Trading",
      contactPerson: "Elena Ramos",
      contactDetails: null,
      address: null,
    });
  });
});
