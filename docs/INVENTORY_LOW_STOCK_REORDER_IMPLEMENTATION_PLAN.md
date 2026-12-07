# Inventory Low-Stock Review and Reorder PR Implementation Plan

**Status:** Proposed. Not started.

**Date:** 2026-12-08.

**Scope:** Build the missing `/inventory/low-stock` screen and the reorder
purchase request it exists to raise. Both inventory roles see the review; only
the Custodian raises the reorder PR. No new table, no migration, no change to
stock balances, and no change to the PO/quote/approval flow.

**Plan of record:** [PLAN.md](PLAN.md) section 7 ("Reorder check") and section 8
("Main screens"), [BUSINESS_RULES.md](BUSINESS_RULES.md) BR-IN-43 and BR-IN-44,
[TEST_SCENARIOS.md](TEST_SCENARIOS.md) SC-IN-23 and SC-PU-10, and the two
flowcharts [Inventory Reorder Point.svg](Flowcharts/Inventory%20Reorder%20Point.svg)
and [Inventory.svg](Flowcharts/Inventory.svg).

---

## 1. Why

The reorder rule is already implemented at the backend level. `checkReorder`
runs after every event that can lower available stock, alerts the Custodian and
the Inventory Manager once per crossing, and includes open PR and PO coverage in
the notification. What is missing is the place the reorder flowchart expects the
Custodian to work:

1. **The review screen.** `inventory-low-stock-review` is defined in
   `navigation.service.ts`, granted to both inventory roles in
   `role-access.service.ts`, and has a nav icon, but it is not in `builtScreens`
   and has no route. `/inventory/low-stock` currently falls through to the
   placeholder in `src/app/(app)/[...path]/page.tsx`.
2. **The reorder PR.** `BR-IN-44` and `SC-PU-10` mark reorder PR creation as
   planned. `purchase_requisitions.request_reason` already includes `"reorder"`
   and `purchase_requisition_lines.requisition_line_id` is already nullable, but
   the only creation service hardcodes `requestReason: "shortage"` and requires
   a source requisition.

The reorder flowchart nodes map to the gap directly:

| Flowchart node | Today |
| --- | --- |
| Stock changes, reserved changes, or a stock check is due | Event-driven check exists; no periodic sweep |
| Read reorder point; available = on hand − set aside | `findAvailableQuantity` |
| Available ≤ point → tell Custodian and Manager | `notifyRoles(..., "stock.reorder_alert")` |
| Check open PRs/POs; find extra quantity to buy | Coverage is computed, but only visible in the notification |
| Extra quantity > 0? → Custodian fills out PR → B to Purchasing | Missing |
| Inventory Manager sets the point; it is not the order quantity | Built |

This plan closes the last two rows. The periodic "stock check is due" trigger
stays out of scope; PLAN section 7 defines the check as event-driven.

---

## 2. Locked decisions

| # | Decision | Choice |
| --- | --- | --- |
| 1 | New persistence | None. The low-stock list is derived; no "alert resolved" table or flag. |
| 2 | What "low stock" means | `reorder_point > 0` and `available <= reorder_point`. A point of zero means none is set (BR-IN-43). |
| 3 | Resolution | An item leaves the list when available rises above its point. A later fall fires a fresh alert, so the list and the unresolved alerts stay equal. |
| 4 | Reorder PR shape | One item per PR in this version: header `request_reason = "reorder"`, one line with `requisition_line_id = null`. Multi-item reorder PRs are a later enhancement. |
| 5 | Who enters the quantity | The Custodian. The point is a review trigger, not an order quantity (PLAN section 7); the screen may show the gap to the point as a hint but never prefills the field. |
| 6 | Duplicate rule | Block a second **open reorder PR** for the same item. Do not block when an open shortage PR or PO covers the item: show the coverage and let the Custodian follow up. |
| 7 | Coverage source | The existing open-PO set (pending approval, for revision, approved, placed, partially received) and open PRs. Reused from `reorder.repository.ts`, so a PR and the PO made from it are not counted twice. |
| 8 | Roles | `inventory_custodian` and `inventory_manager` view; only the Custodian creates. The action enforces the role, not just the UI. |
| 9 | Stock writes | None. The reorder PR changes no balance and calls no function in `stock.service.ts`. |
| 10 | Periodic sweep | Out of scope. No scheduler exists and PLAN does not require one. |

---

## 3. Current state

Already built and verified:

- [x] `/inventory/items`, stock detail, issue queue, AR preparation, delivery
      gate, dispatch, adjustments, and sales deductions.
- [x] `checkReorder` on reservation, sales deduction, approved downward
      adjustment, return to supplier, and reorder-point change.
- [x] Reorder alert with open PO and PR coverage, audit row
      (`inventory.reorder-alert`), and `stock.reorder_alert` notification.
- [x] `purchase_requisitions.request_reason` supports `"reorder"`;
      `purchase_requisition_lines.requisition_line_id` is nullable.
- [x] Purchasing already tolerates a PR with no requisition: the PR queue,
      workspace, DTOs, cancel service, and PO creation all handle
      `requisitionId === null` (`purchase-order.create.service.ts:246`).
- [x] The shortage PR pattern to copy: DTO, action, service, form, audit, and
      notification.

Missing:

- [ ] Low-stock list service and page.
- [ ] `inventory-low-stock-review` in `builtScreens`.
- [ ] `low_stock` notification destination (`/inventory/items` today).
- [ ] Reorder PR DTO, action, service, and form.
- [ ] `insertPurchaseRequisitionLines` accepts `requisitionLineId: null`.
- [ ] Tests for the list and the reorder PR.

---

## 4. Data model

No migration. The existing columns are sufficient:

| Column | Use |
| --- | --- |
| `items.reorder_point` | The review threshold; `0` means none set. |
| `items.item_id`, `item_code`, `item_name`, `unit` | Display and PR line. |
| `stock_balances.quantity_on_hand` (`condition = 'usable'`) | Available is derived as on hand minus active reservations, as today. |
| `purchase_requisitions.request_reason` | `"reorder"`. |
| `purchase_requisitions.status` | Defaults to `"open"`; becomes `"covered"` or `"cancelled"` through the existing flows. |
| `purchase_requisition_lines.requisition_line_id` | `null` for a reorder PR. |
| `purchase_requisition_lines.item_id` | Required; how coverage finds the item. |
| `purchase_requisition_lines.requested_qty` | The Custodian's quantity. |

The only repository type change is widening
`insertPurchaseRequisitionLines` from `requisitionLineId: number` to
`requisitionLineId: number | null` (`purchase-requisition.repository.ts:251`).
The sole caller is the shortage service, so the change is backward compatible.

---

## 5. Flow

```mermaid
flowchart TD
  A([Stock falls to or below reorder point]) --> B[checkReorder: alert Custodian and Manager]
  B --> C[Custodian opens /inventory/low-stock]
  C --> D[See available, point, and open PR/PO coverage]
  D --> E{Open reorder PR for this item?}
  E -->|yes| F([Follow up with Purchasing])
  E -->|no| G[Custodian enters a quantity]
  G --> H[createReorderPurchaseRequisitionService]
  H --> I[PR request_reason=reorder, no requisition line]
  I --> J[Audit and notify Purchasing Staff]
  J --> K([PR appears in /purchasing/requisitions])
  K --> L[Existing quote, PO, and approval flow]
```

The PR does not create spending authority and does not change stock. It only
gives Purchasing the demand it already expects.

---

## 6. Steps

### Step 1 — Low-stock read model

**Files**

- `src/modules/inventory/types/reorder.type.ts`
- `src/modules/inventory/services/reorder.service.ts`
- `src/modules/inventory/services/low-stock.service.ts` (new)
- `src/modules/inventory/index.ts`

**Work**

1. Add the DTO type:

   ```ts
   export type LowStockItem = {
     itemId: number;
     itemCode: string;
     itemName: string;
     unit: string;
     usable: string;
     reserved: string;
     available: string;
     reorderPoint: string;
     isIncomplete: boolean;
     coverage: ReorderCoverage;
   };
   ```

2. In `reorder.service.ts`, export the existing private `findCoverage` as
   `getReorderCoverage(tx, itemId)` and keep `checkReorder` using it. No
   behaviour change.

3. Add `low-stock.service.ts`:

   ```ts
   import "server-only";

   import { db } from "@/db";

   import type { LowStockItem } from "../types/reorder.type";
   import { listItemsWithStock } from "./item.service";
   import { compareQuantities } from "./quantity.service";
   import { getReorderCoverage } from "./reorder.service";

   const ZERO = "0.000";

   export async function listLowStockItems(): Promise<LowStockItem[]> {
     const items = await listItemsWithStock();
     const low = items.filter(
       (item) =>
         compareQuantities(item.reorderPoint, ZERO) > 0 &&
         compareQuantities(item.available, item.reorderPoint) <= 0,
     );

     return Promise.all(
       low.map(async (item) => ({
         itemId: item.itemId,
         itemCode: item.itemCode,
         itemName: item.itemName,
         unit: item.unit,
         usable: item.usable,
         reserved: item.reserved,
         available: item.available,
         reorderPoint: item.reorderPoint,
         isIncomplete: item.isIncomplete,
         coverage: await getReorderCoverage(db, item.itemId),
       })),
     );
   }
   ```

   `getReorderCoverage` runs two small queries per low item. That is acceptable
   for a prototype list and keeps the tested coverage logic in one place. If the
   list grows, batch by `itemId` in a follow-up.

4. Export `listLowStockItems` and the `LowStockItem` type from `index.ts`.

**Done when:** a unit/DB test proves the filter (below point included, above
point excluded, point zero excluded) and that coverage matches
`checkReorder`'s coverage for the same item.

### Step 2 — Low-stock screen and alert routing

**Files**

- `src/app/(app)/inventory/low-stock/page.tsx` (new)
- `src/modules/inventory/components/low-stock-table.tsx` (new)
- `src/modules/core/services/navigation.service.ts`
- `src/modules/core/utils/notification-href.util.ts`
- `src/modules/core/utils/notification-href.util.test.ts`

**Work**

1. Build the page with `requireScreen("inventory-low-stock-review")`, load
   `listLowStockItems()`, and render the table. Both inventory roles reach it
   through the existing role map.

2. Table columns: item code and name, unit, usable, reserved, available,
   reorder point, open coverage, and status. Coverage cells list
   `PO-0007 6 outstanding` and `PR #12 4 not yet ordered`, or
   "No open coverage". Use the existing formatting helpers
   (`formatQuantity`) and `StatusBadge` for "Needs a count" when
   `isIncomplete`. The form sits below the table; there is no per-row action
   column.

3. Empty state: "No items are at or below their reorder point."

4. Add `"inventory-low-stock-review"` to `builtScreens`
   (`navigation.service.ts:18`). The "Later" badge disappears and the catch-all
   placeholder no longer serves the route.

5. Change `notification-href.util.ts` case `"low_stock"` from
   `/inventory/items` to `/inventory/low-stock`, and add a test case.

**Done when:** the route renders for both inventory roles, the placeholder is
gone, and clicking a reorder notification lands on the review screen.

### Checkpoint A

- [ ] `npm run lint && npm run test:run && npm run build` pass.
- [ ] Manual check with seeded low items: the list shows the seeded
      `TIRE-1757013` case and hides items with point zero.
- [ ] No stock or purchasing write paths changed.

### Step 3 — Reorder PR DTO, repository, state lock, and service

**Files**

- `src/modules/purchasing/schemas/purchase-requisition.dto.ts`
- `src/modules/purchasing/repositories/purchase-requisition.repository.ts`
- `src/modules/inventory/services/reorder.service.ts` (add lock helper)
- `src/modules/purchasing/services/purchase-requisition.create-reorder.service.ts` (new)
- `src/modules/purchasing/index.ts`

**Work**

1. Add the DTO:

   ```ts
   export const CreateReorderPurchaseRequisitionDto = z.object({
     itemId: id,
     requestedQty: quantity, // positive, up to 3 decimals
   });
   ```

2. Widen `insertPurchaseRequisitionLines` to accept
   `requisitionLineId: number | null`. No other caller changes.

3. Add `findOpenReorderPurchaseRequisitionForItem(tx, itemId)`:

   ```sql
   select pr.purchase_requisition_id
   from purchase_requisition_lines prl
   join purchase_requisitions pr on pr.purchase_requisition_id = prl.purchase_requisition_id
   where prl.item_id = $1
     and prl.requisition_line_id is null
     and pr.status = 'open'
   limit 1
   ```

   This is the duplicate guard. A shortage PR or a PO is coverage, not a
   duplicate; those are shown on the screen.

4. Add `lockReorderState(tx, itemId)` to `reorder.service.ts` and export it:

   ```ts
   export type ReorderState = {
     itemCode: string;
     itemName: string;
     unit: string;
     reorderPoint: string;
     available: string;
     coverage: ReorderCoverage;
   };

   export async function lockReorderState(
     tx: Tx,
     itemId: number,
   ): Promise<ReorderState | null>;
   ```

   It locks the item's usable balance (`lockBalance`), then reads
   `findItemForReorder`, `findAvailableQuantity`, and `getReorderCoverage` in
   the same transaction. Purchasing is above inventory in the dependency order,
   so this cross-module service call is allowed. It serialises two custodians
   trying to raise a PR for the same item. Export it from
   `src/modules/inventory/index.ts`.

5. Add the service, following
   `purchase-requisition.create.service.ts`:

   ```ts
   export async function createReorderPurchaseRequisitionService(
     actor: AppUser,
     dto: CreateReorderPurchaseRequisitionDto,
   ): Promise<{ purchaseRequisitionId: number }>;
   ```

   Inside one `runBusinessEvent` transaction:

   - `lockReorderState`; block if the item does not exist.
   - Block if `reorderPoint <= 0` ("No reorder point is set for this item.").
   - Block if `available > reorderPoint` ("This item is no longer at or below
     its reorder point.").
   - Block if `findOpenReorderPurchaseRequisitionForItem` finds one.
   - Insert the header with `requestReason: "reorder"`.
   - Insert one line with `requisitionLineId: null`, `itemId`, and the
     validated quantity.
   - Record `purchase_requisition.create` with
     `{ itemId, requestReason: "reorder", requestedQty }` and the coverage
     snapshot.
   - Notify `purchasing_staff` with type `purchase_requisition_created` and a
     message naming the PR number, item code, and quantity.

   Return the new ID. Do not write stock, do not touch the requisition module,
   and do not create a PO.

6. Export the service from `purchasing/index.ts`.

**Done when:** a DB test creates the PR, sees `requestReason = "reorder"` and a
null requisition line, and gets a block on the second attempt.

### Step 4 — Action and form

**Files**

- `src/modules/purchasing/actions/action.create-reorder-requisition.ts` (new)
- `src/modules/purchasing/components/reorder-pr-form.tsx` (new)
- `src/app/(app)/inventory/low-stock/page.tsx` (wire the form)

**Work**

1. Add the action with `requireRole(["inventory_custodian"],
   "purchase_requisition.create")`, parse with the DTO, call one service, and
   revalidate `/inventory/low-stock`, `/inventory/items`, and
   `/purchasing/requisitions`. Return the standard `ActionResult`.

2. Build the form as a client component in **purchasing**, following
   `create-purchase-requisition-form.tsx` and the native `<select>` pattern in
   `adjustment-form.tsx`:

   - A select of the low-stock items that do not already have an open reorder
     PR.
   - A quantity input, empty by default. Show a read-only hint for the selected
     item: "Available 2 / point 8; open coverage 6."
   - A short note: "This raises a purchase request for review. It does not
     approve spending."
   - `FormMessage` and `SubmitButton`.

   Keep the form in purchasing because it creates a purchase requisition.
   Inventory components must not import purchasing components; the app page is
   the composition point, exactly as the requisition detail page composes
   `PurchaseRequestPanel` from purchasing.

3. On the low-stock page, render the table first, then the form below it for
   `inventory_custodian` only, passing the low-stock rows. The Inventory Manager
   sees the table and coverage without the form.

**Done when:** the seeded Custodian can raise a PR from the screen, and the PR
shows in `/purchasing/requisitions` labelled "Reorder" with no RF link.

### Checkpoint B

- [ ] The full local suite passes with `TEST_DATABASE_URL` set.
- [ ] A reorder PR can be drawn into the existing quote, PO editor, Accounting
      review, and receiving flow without code changes.
- [ ] The PR cancel flow works for a PR with no requisition.

### Step 5 — Tests

**Files**

- `src/modules/inventory/services/low-stock.service.test.ts` (DB-backed)
- `src/modules/purchasing/services/purchase-requisition.reorder.service.test.ts` (DB-backed)
- `src/modules/core/utils/notification-href.util.test.ts`

**Cases**

Low-stock list:

1. An item at the point and one below are listed; an item above is not; an item
   with point `0` is not.
2. Coverage returns the open PO outstanding quantity and open PR unordered
   quantity.
3. Raising available above the point removes the item (a reservation release or
   receipt).
4. `isIncomplete` is carried through.

Reorder PR:

1. Creates an open `"reorder"` PR with one line and `requisitionLineId === null`.
2. Writes the audit row and notifies Purchasing Staff.
3. A second open reorder PR for the same item is blocked.
4. A shortage PR for a different requisition does not block the reorder PR
   (coverage is shown, not treated as a duplicate).
5. An item with point `0` is blocked.
6. An item that has risen above its point is blocked.
7. Quantity validation rejects zero, negatives, and more than 3 decimals.
8. The reorder coverage query sees the new PR, so a later alert does not
   double-count it.

Use `describeWithDatabase`, `resetDatabase`, `createUsersForEveryRole`, and the
`@/test/stock-fixtures` helpers. The suite skips without `TEST_DATABASE_URL`;
CI injects placeholders and runs no DB tests.

### Step 6 — Docs and verification

**Docs**

- `BUSINESS_RULES.md`: change BR-IN-44 and BR-PU-02 to "Built" and note the
  reorder PR.
- `PHASE_CHECKLIST.md`: check the low-stock review and reorder PR under Phase 7
  visibility.
- `TEST_SCENARIOS.md`: mark SC-PU-10 "Built" and add the screen step to
  SC-IN-23.
- `NAVIGATION.md` section C: remove the low-stock to-do.

**Verification**

```bash
npm run lint
npm run test:run
npm run build
```

Manual pass with the seeded users:

1. Liza (Custodian) opens `/inventory/low-stock`; `TIRE-1757013` appears with
   its seeded coverage.
2. She raises a reorder PR; it appears in `/purchasing/requisitions` as
   "Reorder" and has no RF link.
3. A second attempt for the same item is blocked with a readable message.
4. Nestor (Inventory Manager) sees the list but not the form.
5. A reorder notification opens `/inventory/low-stock`.

---

## 7. Business rules touched

No new rule is introduced. The work completes existing rules:

| Rule | Effect |
| --- | --- |
| BR-IN-43 | Unchanged. The alert still fires once per crossing; the screen only displays the state. |
| BR-IN-44 | Completes the "Custodian enters the quantity after checking coverage" half; the alert remains informational and creates no PR by itself. |
| BR-PU-02 (reorder) | A reorder PR is an open demand with no requisition line and no spending authority. Its status goes from "planned" to built. |
| BR-IN-01 | Untouched. No stock write is added. |

---

## 8. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Cross-module coupling | The low-stock read stays in `inventory/repositories/reorder.repository.ts`, which already reads purchasing tables. Purchasing calls the inventory service, never the reverse. |
| Null requisition line breaks an existing query | The PR queue, workspace, DTOs, cancel service, and PO creation already handle `number \| null`; the shortage create service is not used for reorder PRs. The only required change is the insert helper's type. Test the queue, workspace, cancel, and PO creation with a reorder PR. |
| Duplicate PRs from two custodians | `lockReorderState` holds the usable balance lock, then checks for an open reorder PR inside the same transaction. |
| The screen suggests an order quantity | The quantity field starts empty; the gap to the point is a hint only, consistent with PLAN section 7. |
| N+1 coverage queries | Bounded by the low-stock list size; batch by `itemId` later if the list grows. |
| DB tests do not run in CI | They skip without `TEST_DATABASE_URL`; run them locally and record it in the PR. |
| Scope creep into the count flow | The in-flow count, waiting-state view, and periodic sweep are deliberately deferred (section 10). |

---

## 9. Questions and resolutions

**One PR per item or one multi-item PR?**
One per item for this version. It satisfies SC-PU-10, keeps the form small, and
matches the existing single-item create pattern. The flowchart's "extra items"
is satisfied across rows; batching several items into one PR is a later
enhancement that changes only the form and the DTO.

**Block when an open shortage PR or PO already covers the item?**
No. PLAN says the Custodian checks coverage and then enters the quantity; the
point is not the order quantity. The screen shows the coverage and the Custodian
decides. Only a second open **reorder** PR is blocked, so the same demand is
never raised twice from the same review.

**Where does the button live?**
In purchasing, because it creates a purchase requisition. The page composes it,
following the `PurchaseRequestPanel` precedent.

**Does the screen need an audit join for "unresolved" alerts?**
No. An item above its point is absent from the list; when it falls again,
`checkReorder` fires a fresh alert because `wasAbove` is true. The list and the
unresolved set stay equal without reading the audit log.

---

## 10. Deferred and out of scope

- **In-flow count linkage.** Add a "Needs a count" badge and a link to
  `/inventory/adjustments` from the issue queue and stock detail, with the item
  preselected. The rules already work; this is UX only. (S)
- **"Waiting for items on the way to be accepted" view.** The app models it as
  `out_for_delivery` and returns via connector F; a dedicated queue is optional.
  (S)
- **Dispatch notification recipient.** `dispatchRequisitionService` notifies
  `submittedBy`; the flowchart says "tell requester". Send to
  `requestedForUserId ?? submittedBy`. (S)
- **Periodic "stock check is due" sweep.** Needs scheduler infrastructure and is
  not required by PLAN. (L)
- **Multi-item reorder PRs.** Form and DTO change only.
- **Supplier return UI.** Backend only today; not part of either flowchart.
- **Opening-balance setup screen.** Phase 8.
- **Dashboard low-stock card.** Phase 7 visibility; can reuse
  `listLowStockItems()`.

---

## 11. Suggested local commits

1. `feat(inventory): add low-stock read model`
2. `feat(inventory): add low-stock review screen`
3. `feat(purchasing): create reorder purchase requisitions`
4. `test(purchasing): cover reorder purchase request creation`
5. `docs(inventory): update reorder status and checklist`

Do not commit the plan file with the first feature commit unless the team wants
it in the PR; if it is committed, use `docs(inventory): add low-stock reorder plan`.

---

## 12. Definition of done

- [ ] `/inventory/low-stock` renders for the Custodian and Inventory Manager;
      the placeholder is gone and `builtScreens` includes
      `inventory-low-stock-review`.
- [ ] The list shows only items with a positive reorder point at or below it,
      with available, reserved, point, coverage, and the incomplete-balance
      badge.
- [ ] Low-stock notifications open `/inventory/low-stock`.
- [ ] The Custodian can raise one reorder PR per low item from the screen.
- [ ] The PR has `request_reason = "reorder"` and a null requisition line, shows
      as "Reorder" in Purchasing, and has no RF link.
- [ ] A second open reorder PR for the same item is blocked on the server.
- [ ] The PR flows through the existing quote, PO, Accounting review, and
      receiving paths with no changes.
- [ ] New DB-backed tests pass locally with `TEST_DATABASE_URL`.
- [ ] `npm run lint && npm run test:run && npm run build` pass.
- [ ] BR-IN-44, BR-PU-02, SC-PU-10, the phase checklist, and the navigation
      to-do are updated.

---

## 13. Size estimate

**M.** About 13–15 files and 800–900 lines including tests. No migration, no new
table, no stock-service change. The reorder alert, coverage queries, and the
null-requisition tolerance in purchasing already exist, so the work is a read
model, one screen, one service, one form, and their tests.
