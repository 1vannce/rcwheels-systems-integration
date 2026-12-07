import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import {
  auditLog,
  stockMovements,
  supplierReceiptLines,
  supplierReceipts,
  users,
} from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import { BlockedActionError } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem, createSupplierReceiptLine } from "@/test/stock-fixtures";

import { signSupplierReceiptAction } from "../actions/supplier-receiving.actions";
import {
  getSupplierReceiptDetailService,
  signSupplierReceiptService,
  supplierReceiptViewRoles,
} from "./supplier-receipt-document.service";

// The printable Supplier Receipt and its one-time sign-off. Only the Next.js
// request APIs are faked for the action tests; the services and queries run
// against the test database.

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

describeWithDatabase("supplier receipt document", () => {
  let people: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
    session.authUserId = null;
  });

  afterAll(closeDatabase);

  /**
   * A recorded receipt with one inspected line. The stock fixtures create the
   * supplier, PO, receipt, and line the same way the receiving flow leaves
   * them.
   */
  async function recordReceipt(acceptedQty = "6", unitPrice = "150") {
    const itemId = await createItem(`SR-DOC-${crypto.randomUUID().slice(0, 8)}`);
    const receiptLineId = await createSupplierReceiptLine(
      people.inventory_custodian.userId,
      itemId,
      acceptedQty,
      unitPrice,
    );
    const [line] = await db
      .select()
      .from(supplierReceiptLines)
      .where(eq(supplierReceiptLines.supplierReceiptLineId, receiptLineId));
    const [receipt] = await db
      .select()
      .from(supplierReceipts)
      .where(eq(supplierReceipts.supplierReceiptId, line.supplierReceiptId));

    return { itemId, receipt };
  }

  it("builds the printable receipt with its supplier, lines, and accepted value", async () => {
    const { receipt } = await recordReceipt("6", "150");
    await db
      .update(supplierReceipts)
      .set({ deliveredByName: "Rey Delgado" })
      .where(eq(supplierReceipts.supplierReceiptId, receipt.supplierReceiptId));

    const detail = await getSupplierReceiptDetailService(
      people.inventory_custodian,
      receipt.supplierReceiptId,
    );

    expect(detail).not.toBeNull();
    expect(detail).toMatchObject({
      supplierReceiptId: receipt.supplierReceiptId,
      deliveryReceiptNo: "DR-TEST",
      deliveredByName: "Rey Delgado",
      receivedByName: people.inventory_custodian.fullName,
      signedAt: null,
      signedByName: null,
      supplier: { supplierName: "Test Supplier" },
    });
    expect(detail?.lines).toHaveLength(1);
    expect(detail?.lines[0]).toMatchObject({
      itemCode: expect.any(String),
      orderedQty: "6.000",
      deliveredQty: "6.000",
      acceptedQty: "6.000",
      rejectedQty: "0.000",
      unitPrice: "150.00",
    });
    expect(detail?.acceptedTotalCents).toBe(90000); // 6 × ₱150.00
  });

  it("rounds the accepted value half-up like the PO totals", async () => {
    const { receipt } = await recordReceipt("2.5", "19.99");

    const detail = await getSupplierReceiptDetailService(
      people.inventory_custodian,
      receipt.supplierReceiptId,
    );

    expect(detail?.acceptedTotalCents).toBe(4998); // 2.5 × 19.99 = 49.975
  });

  it.each(supplierReceiptViewRoles)("lets the %s role open it", async (role) => {
    const { receipt } = await recordReceipt();

    const detail = await getSupplierReceiptDetailService(
      people[role],
      receipt.supplierReceiptId,
    );

    expect(detail?.supplierReceiptId).toBe(receipt.supplierReceiptId);
  });

  it.each([
    "requester",
    "requisition_approver",
    "inventory_manager",
  ] as const)("refuses the %s role", async (role) => {
    const { receipt } = await recordReceipt();

    await expect(
      getSupplierReceiptDetailService(people[role], receipt.supplierReceiptId),
    ).rejects.toBeInstanceOf(BlockedActionError);
  });

  it("returns null for a receipt that does not exist", async () => {
    expect(
      await getSupplierReceiptDetailService(people.inventory_custodian, 999999),
    ).toBeNull();
  });

  describe("signing", () => {
    async function readReceipt(supplierReceiptId: number) {
      const [row] = await db
        .select()
        .from(supplierReceipts)
        .where(eq(supplierReceipts.supplierReceiptId, supplierReceiptId));

      return row;
    }

    async function auditActions(action: string) {
      return db.select().from(auditLog).where(eq(auditLog.action, action));
    }

    it("records the signer and time without touching stock", async () => {
      const { receipt } = await recordReceipt();

      const result = await signSupplierReceiptService(
        people.inventory_custodian,
        receipt.supplierReceiptId,
      );
      const signed = await readReceipt(receipt.supplierReceiptId);

      expect(signed.signedBy).toBe(people.inventory_custodian.userId);
      expect(signed.signedAt).toBeInstanceOf(Date);
      expect(result.signedAt.getTime()).toBe(signed.signedAt?.getTime());
      expect(await db.select().from(stockMovements)).toHaveLength(0);
      expect(await auditActions("supplier_receipt.sign")).toHaveLength(1);

      const detail = await getSupplierReceiptDetailService(
        people.inventory_custodian,
        receipt.supplierReceiptId,
      );
      expect(detail?.signedByName).toBe(people.inventory_custodian.fullName);
    });

    it("refuses a second signature and audits the refusal", async () => {
      const { receipt } = await recordReceipt();
      await signSupplierReceiptService(
        people.inventory_custodian,
        receipt.supplierReceiptId,
      );

      await expect(
        signSupplierReceiptService(people.inventory_custodian, receipt.supplierReceiptId),
      ).rejects.toThrow("already signed");
      expect(await auditActions("blocked:supplier_receipt.sign")).toHaveLength(1);
    });

    it("refuses a signer other than the Custodian", async () => {
      const { receipt } = await recordReceipt();

      await expect(
        signSupplierReceiptService(people.delivery_operations, receipt.supplierReceiptId),
      ).rejects.toBeInstanceOf(BlockedActionError);

      expect((await readReceipt(receipt.supplierReceiptId)).signedAt).toBeNull();
      expect(await auditActions("blocked:supplier_receipt.sign")).toHaveLength(1);
    });

    describe("sign action", () => {
      async function signInAs(user: AppUser) {
        const [row] = await db
          .select({ authUserId: users.authUserId })
          .from(users)
          .where(eq(users.userId, user.userId));

        session.authUserId = row.authUserId;
      }

      function form(supplierReceiptId: number): FormData {
        const data = new FormData();
        data.set("supplierReceiptId", String(supplierReceiptId));

        return data;
      }

      it("signs as the Custodian", async () => {
        const { receipt } = await recordReceipt();
        await signInAs(people.inventory_custodian);

        const result = await signSupplierReceiptAction(
          null,
          form(receipt.supplierReceiptId),
        );

        expect(result).toMatchObject({ ok: true });
        expect((await readReceipt(receipt.supplierReceiptId)).signedAt).toBeInstanceOf(
          Date,
        );
      });

      it("blocks and audits another role", async () => {
        const { receipt } = await recordReceipt();
        await signInAs(people.delivery_operations);

        const result = await signSupplierReceiptAction(
          null,
          form(receipt.supplierReceiptId),
        );

        expect(result.ok).toBe(false);
        expect((await readReceipt(receipt.supplierReceiptId)).signedAt).toBeNull();
        expect(await auditActions("blocked:supplier_receipt.sign")).toHaveLength(1);
      });

      it("rejects an invalid receipt id", async () => {
        await signInAs(people.inventory_custodian);

        const result = await signSupplierReceiptAction(null, form(0));

        expect(result).toMatchObject({ ok: false });
      });
    });
  });
});
