import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it, vi } from "vitest";

import { db } from "@/db";
import { auditLog, suppliers, users } from "@/db/schema";
import { appRoles, type AppRole, type AppUser } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";

import { createSupplierAction } from "./action.create-supplier";
import { updateSupplierAction } from "./action.update-supplier";

const session = vi.hoisted(() => ({ authUserId: null as string | null }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({
        data: session.authUserId ? { claims: { sub: session.authUserId } } : null,
      }),
    },
  }),
}));

const nonPurchasingRoles = appRoles.filter((role) => role !== "purchasing_staff");

function form(entries: Record<string, string>): FormData {
  const data = new FormData();

  for (const [key, value] of Object.entries(entries)) {
    data.set(key, value);
  }

  return data;
}

describeWithDatabase("supplier actions", () => {
  let people: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
    session.authUserId = null;
  });

  afterAll(closeDatabase);

  async function signInAs(user: AppUser) {
    const [row] = await db
      .select({ authUserId: users.authUserId })
      .from(users)
      .where(eq(users.userId, user.userId));

    session.authUserId = row.authUserId;
  }

  it("lets Purchasing Staff create and update a supplier via server actions", async () => {
    await signInAs(people.purchasing_staff);

    const createResult = await createSupplierAction(
      null,
      form({
        supplierName: "Lapu-Lapu Tire Hub",
        contactPerson: "Rico Lim",
        contactDetails: "rico@tirehub.test",
        address: "Lapu-Lapu City",
      }),
    );

    expect(createResult).toEqual({
      ok: true,
      message: 'Supplier "Lapu-Lapu Tire Hub" added.',
    });

    const [created] = await db.select().from(suppliers);
    expect(created).toMatchObject({
      supplierName: "Lapu-Lapu Tire Hub",
      contactPerson: "Rico Lim",
    });

    const updateResult = await updateSupplierAction(
      null,
      form({
        supplierId: String(created.supplierId),
        supplierName: "Lapu-Lapu Tire Hub Inc.",
        contactPerson: "Rico Lim Jr.",
        contactDetails: "",
        address: "Mactan, Lapu-Lapu City",
      }),
    );

    expect(updateResult).toEqual({
      ok: true,
      message: 'Supplier "Lapu-Lapu Tire Hub Inc." saved.',
    });

    const [updated] = await db
      .select()
      .from(suppliers)
      .where(eq(suppliers.supplierId, created.supplierId));
    expect(updated).toMatchObject({
      supplierName: "Lapu-Lapu Tire Hub Inc.",
      contactPerson: "Rico Lim Jr.",
      contactDetails: null,
      address: "Mactan, Lapu-Lapu City",
    });
  });

  it("blocks and audits every role except purchasing_staff on create and update actions", async () => {
    const [existing] = await db
      .insert(suppliers)
      .values({ supplierName: "Sugbo Tire Trading" })
      .returning();

    for (const role of nonPurchasingRoles) {
      await signInAs(people[role]);

      const createBlocked = await createSupplierAction(
        null,
        form({ supplierName: "Blocked Supplier" }),
      );
      const updateBlocked = await updateSupplierAction(
        null,
        form({
          supplierId: String(existing.supplierId),
          supplierName: "Renamed By Wrong Role",
        }),
      );

      expect(createBlocked.ok).toBe(false);
      expect(updateBlocked.ok).toBe(false);
    }

    const audits = await db.select().from(auditLog);
    expect(
      audits.filter((entry) => entry.action === "blocked:supplier.create"),
    ).toHaveLength(nonPurchasingRoles.length);
    expect(
      audits.filter((entry) => entry.action === "blocked:supplier.update"),
    ).toHaveLength(nonPurchasingRoles.length);
  });
});
