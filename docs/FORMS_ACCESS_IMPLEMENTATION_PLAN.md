# Forms Access Implementation Plan

**Status:** Planned. No code has been changed.

**Date:** 2026-12-08.

**Base branch:** `main`.

**Base commit:** `dea7d68 Merge pull request #127 from 1vannce/feat/purchasing-DR-signing`.

**Scope:** Close the application-layer information silo by adding cross-module table views that make every official form findable and readable, add a related-forms chain to requisition and purchase-order detail pages, add a requests-in-flight stage matrix, add a role-filtered exceptions table, and add printable/read-only sheets for the six forms named below.

**Plan of record:** [PLAN.md](PLAN.md), [BUSINESS_RULES.md](BUSINESS_RULES.md), [ERD/ERD.md](ERD/ERD.md), [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md), [AGENTS.md](../AGENTS.md).

**No database change:** This plan adds no tables and no migrations. Every row is a read projection over existing tables. `document_attachments`, `notifications`, and all stock tables stay unchanged.

---

## 1. Why this plan exists

The project already has one database, cross-module foreign keys, connectors A–G, and role queues. The data is not siloed. The remaining silo is at the **application layer**:

- each role sees only its own module's table;
- a form disappears from view when it moves to the next stage;
- there is no screen that answers "where is RF-0042 now and what forms exist for it?";
- only the Supplier Receipt has a printable document;
- the dashboard is a navigation launcher, not a work view;
- a requester cannot see the purchase order or receipt behind their own request.

This plan makes the forms **findable**, **cross-linked**, and **readable** without granting any new write permission.

---

## 2. Locked decisions

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Views in scope | Form register, related-forms chain on requisition and PO detail, requests-in-flight, exceptions. |
| 2 | Register access | All roles can open `/forms`; rows are filtered by the actor's existing record access plus the linked-read rule. |
| 3 | Read model | The page composes each module's public `index.ts` service. No new reporting module and no cross-module repository import. |
| 4 | Linked read-only | A viewer who can read an anchor record may read its linked requisition, purchasing, and delivery forms read-only. Inventory adjustments and sales deductions stay inventory-role only. |
| 5 | Writes | No new write action. Every existing write stays role-gated. Linked read never grants place, approve, receive, sign, or cancel. |
| 6 | Printable forms | Requisition (RF), Purchase Request (PR), Purchase Order (PO), Acknowledgement Receipt (AR), Supplier Discrepancy (SDR), Requester Discrepancy (RDR). Supplier Receipt keeps its existing sheet. |
| 7 | Print layout | Match the existing `supplier-receipt-sheet.tsx`: A4 sheet, brand header, document number, lines, totals, signature block, browser print to PDF. |
| 8 | Print entry points | Register row and existing detail pages. |
| 9 | Read-only view | The print sheet doubles as the read-only view for linked readers. It has no action controls. |
| 10 | Attachments | Out of scope. The five existing target kinds stay unchanged. |
| 11 | Exceptions location | New `/exceptions` route in the Shared navigation group. |
| 12 | Exception visibility | Role-specific categories, defined in section 7. |
| 13 | Requests in flight | Stage matrix, one row per requisition, all roles actor-filtered. |
| 14 | Table primitive | Build a shared `DataTable`; do not copy the bespoke table markup into four more screens. |
| 15 | Tests | Unit tests for mapping, filters, and visibility; DB-backed tests for the cross-role access matrix. |
| 16 | Navigation | New Shared group: Forms, Exceptions, In flight. |
| 17 | Routes | `/forms`, `/exceptions`, `/in-flight`; per-record `/print` subroutes. |
| 18 | Document numbers | Add `AR-####`, `SDR-####`, `RDR-####`, `RT-####`, `ADJ-####`, `SD-####`, matching the existing `RF-`, `PR-`, `PO-`, `SR-` formatters. |
| 19 | Migration | None. |
| 20 | Out of scope | Generic form builder, document register, dashboard work queue, server-side PDF generation, email, attachments, new business writes, branch features. |

---

## 3. Current state

### 3.1 Existing table views

| Module | Existing component |
| --- | --- |
| Requisition | `requisition-table.tsx`, `my-requests-view.tsx`, `issue-queue.tsx`, `dispatch-queue.tsx`, `delivery-gate` list, `ar-preparation` list |
| Inventory | `item-table.tsx`, `adjustment-table.tsx`, `sales-deduction-table.tsx`, `low-stock-table.tsx` (low-stock review, added by `feat/inventory-low-stock-reorder`) |
| Purchasing | `purchase-requisition-queue.tsx`, `purchase-order-list.tsx`, `open-purchase-order-list.tsx`, `supplier-directory.tsx`, `accounting-review-queue.tsx`, `supplier-quote-comparison.tsx` |
| Delivery | `receiving-queue-table.tsx`, `delivery-queue-table.tsx`, `discrepancy-table.tsx`, `return-tables.tsx` |
| Shared | `notification-list.tsx`, dashboard launcher, requisition timeline |

### 3.2 Existing services to reuse

- `getRequisitionDetailService(actor, requisitionId)` and `canViewRequisitionUtil(actor, requisition)`.
- `listMyRequestsService`, `listPendingApprovalsService`, `listAllRequisitionsService`, `listCompletedRequisitionsService`.
- `listOpenPurchaseRequisitionsService`, `listPurchaseOrdersService`, `listPendingPurchaseOrdersService`, `listOpenPurchaseOrdersService`, `listPurchaseOrdersForReceivingService`.
- `listSupplierReceiptsForOrder`, `getSupplierReceiptDetailService`.
- `listSupplierDiscrepancies(actor)`, `getSupplierDiscrepancy(actor, id)`.
- `listDiscrepancies(actor)`, `listReturnsToReceive()`, `listReturnLinesToInspect()`.
- `listInternalDeliveryQueue()`, `listDeliveriesToAccept(actor)`.
- `listAdjustments()`, `listSalesDeductions()`, `listItemsWithStock()`.
- `getRequisitionTimeline(viewer, requisitionId)` for the existing event timeline.

### 3.3 Existing access helpers

- `requireUser()` and `requireScreen(screen)` in `core`.
- `authorizeScreen`/`authorizeRole` record blocked attempts.
- `canViewRequisitionUtil` is the record-level RF rule.
- `AttachmentTargetKind` has five kinds and is not changed by this plan.

### 3.4 What is missing

- No shared `DataTable`.
- No `FormRow` type or form-register service.
- No cross-module chain service.
- No read-only PO/PR/AR/SDR/RDR sheet.
- No `/forms`, `/exceptions`, or `/in-flight` screen.
- No `AR-`, `SDR-`, `RDR-`, `RT-`, `ADJ-`, or `SD-` formatter.

---

## 4. Access model

### 4.1 Anchor rule

Every form row has an anchor:

- a requisition id for RF, PR, PO, supplier receipt, AR, SDR, RDR, and return;
- a purchase-order id for PO, supplier receipt, and SDR;
- no anchor for stock adjustments and sales deductions.

A viewer may read a form when at least one condition holds:

1. **Existing owner access.** The viewer's role already has the form's screen or service in `role-access.service.ts` and the module service allows that record.
2. **Requisition anchor.** The viewer can read the anchor requisition through `canViewRequisitionUtil`, and the form is downstream of that requisition.
3. **Purchase-order anchor.** The viewer can read the anchor purchase order, and the form is linked to that purchase order. This covers Purchasing, Accounting, Custodian, Delivery Operations, and the administrator.
4. **Inventory own access.** Stock adjustments and sales deductions are readable only by Inventory Custodian, Inventory Manager, and System Administrator.

The linked-read rule adds **read** access only. It does not add a role screen, a server action, or a write service.

### 4.2 Linked-read matrix

`V` = readable through the register, related-forms table, or print sheet. `O` = own or assigned records only. `-` = not shown.

| Form | Requester | Approver | Custodian | Manager | Purchasing | Accounting | Delivery Ops | Admin |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| RF | O | O | V | V | V via linked PR/PO | V via linked PO | O delivery states | V |
| PR | V via RF | V via RF | V | V | V | V | V via PO | V |
| PO | V via RF | V via RF | V | V | V | V | V via PO | V |
| Supplier Receipt | V via RF/PO | V via RF/PO | V | V | V | V | V | V |
| AR | O | V via RF | V | V via RF/PO | V via RF/PO | V via RF/PO | V | V |
| SDR | V via RF/PO | V via RF/PO | V | V via PO | V | V | V via PO | V |
| RDR | O | O | V | V via RF | V via RF/PO | V via RF/PO | V | V |
| Return | O | O | V | V via RF | V via RF/PO | V via RF/PO | V | V |
| Stock Adjustment | - | - | V | V | - | - | - | V |
| Sales Deduction | - | - | V | - | - | - | - | V |

`V` means the form is readable when the viewer can read at least one anchor record (the RF, the PO, or both). It is not a blanket all-records grant. `O` means only the viewer's own or assigned records. The module services apply the anchor rule; the matrix shows the maximum reach.

Two consequences must be written into the tests:

- A requester can open the PO and receipt behind their request, but cannot place, approve, receive, sign, or cancel.
- Purchasing and Accounting can open the source RF, but only through the read-only print sheet, and only while a linked PR/PO exists.

### 4.3 Server-side enforcement

- Pages use `requireUser()` for shared routes and `requireScreen()` only for module-owned routes.
- Module read services take `actor: AppUser` and return `null` or `[]` when the record is not readable.
- A denied record-level read is recorded with `recordBlockedAction` where the record id is known; the page then calls `notFound()`.
- No read service accepts a role, user id, or access flag from the browser.
- When a higher module must vouch for a lower record, the higher module returns a boolean to the server page. The lower read service accepts that boolean as a server-computed flag. The only case in this plan is Purchasing/Accounting reading the source RF through a linked PR/PO.

### 4.4 Linked-read implementation notes

- `purchasing` may import `requisition` services; it already imports `getRequisitionDetailService`.
- `delivery` may import `purchasing`, `requisition`, and `inventory`.
- `inventory` may import `core` only, so inventory row services stay inventory-owned.
- Add `requisition.canViewRequisitionsService(actor, ids)` and `purchasing.canViewPurchaseOrdersService(actor, ids)` as batch helpers. They return a `Set<number>` and avoid N+1 checks in register and in-flight composition.
- Add `purchasing.canReadRequisitionThroughPurchaseService(actor, requisitionId)` for the RF print sheet. It returns true when a PR or PO line linked to that requisition is readable by the actor.
- The RF print service signature is `getRequisitionPrintService(actor, requisitionId, linkedPurchaseAccess: boolean)`. It checks `canViewRequisitionUtil(actor, requisition) || linkedPurchaseAccess`.
- The in-flight and register pages never call an unchecked service.

---

## 5. Shared application-layer design

### 5.1 `FormRow` type

Create `src/modules/core/types/form-row.type.ts`:

```ts
export const formTypes = [
  "requisition",
  "purchase_requisition",
  "purchase_order",
  "supplier_receipt",
  "acknowledgement_receipt",
  "supplier_discrepancy",
  "internal_discrepancy",
  "return",
  "stock_adjustment",
  "sales_deduction",
] as const;

export type FormType = (typeof formTypes)[number];

export type FormModule = "Requisition" | "Inventory" | "Purchasing" | "Delivery";

export type FormStatusTone = "waiting" | "active" | "review" | "done" | "closed";

export type FormRow = {
  /** Stable row identity: `${formType}:${sourceId}`. */
  key: string;
  formType: FormType;
  reference: string;
  title: string;
  module: FormModule;
  sourceReference: string | null;
  sourceHref: string | null;
  ownerName: string;
  occurredAt: Date;
  statusLabel: string;
  statusTone: FormStatusTone;
  quantitySummary: string | null;
  valueCents: number | null;
  /** Canonical page for owners, or the print/read-only sheet for linked readers. */
  href: string | null;
  printHref: string | null;
  waitingForRoles: readonly AppRole[];
  anchorRequisitionId: number | null;
  anchorPurchaseOrderId: number | null;
};
```

`AppRole` is imported from the existing `role.type.ts`. No module enum is imported into `core`.

### 5.2 `DataTable`

Create `src/components/data-table.tsx` as a server component:

- props: `columns`, `rows`, `getRowKey`, `empty`, `caption`, `getRowClassName`, `footer`;
- column shape: `{ key, header, cell(row), align?, className? }`;
- renders the existing `data-table` class, `<thead>`, `<tbody>`, `<tfoot>`;
- row links are cells, not whole-row JavaScript;
- no client state.

Create `src/components/table-filter-bar.tsx` as a server component that renders `<form method="get">` with `input`, `select`, and a submit button. This keeps filters in the URL without client JavaScript.

Create `src/components/table-pagination.tsx` as a server component that renders previous/next links from `page`, `pageSize`, and `total`.

Create `src/lib/table-params.ts`:

- `parseTableParams(searchParams)`;
- safe defaults: `page=1`, `pageSize=25`, `sort=occurredAt`, `dir=desc`;
- allowed sort keys and filter keys per screen;
- `buildTableHref(path, params)`.

### 5.3 Shared merge/filter helpers

Create `src/modules/core/utils/form-row.util.ts`:

- `mergeFormRows(...groups: FormRow[][]): FormRow[]` — dedupe by `key`, newest first;
- `filterFormRows(rows, filters)` — type, status, module, scope (`all`, `mine`, `waiting`), search, date range;
- `paginateRows(rows, page, pageSize)`;
- `sortFormRows(rows, key, dir)`.

These are pure functions and are unit-tested.

### 5.4 Document number formatters

Add and export:

| Prefix | File |
| --- | --- |
| `AR-####` | `src/modules/requisition/utils/ar-number.util.ts` |
| `SDR-####`, `RDR-####` | `src/modules/delivery/utils/discrepancy-number.util.ts` |
| `RT-####` | `src/modules/delivery/utils/return-number.util.ts` |
| `ADJ-####`, `SD-####` | `src/modules/inventory/utils/form-number.util.ts` |

Each formatter is pure, takes the numeric id, and pads to four digits. Existing `formatRfNumber`, `formatPrNumber`, `formatPoNumber`, and `formatSupplierReceiptNumber` are reused.

### 5.5 Document sheet layout

Extract the reusable parts of `supplier-receipt-sheet.tsx` into `src/components/document-sheet.tsx`:

- `DocumentSheet` — A4 page wrapper and print classes;
- `DocumentHeader` — brand, title, number, subtitle, status badge;
- `DocumentMeta` — two-column definition list;
- `DocumentLines` — the table shell with footer;
- `SignatureBlock` — name, role, date, signature line.

Migrate the supplier receipt sheet to the shared components in its own commit, with no visual change. Then build the six new sheets on the same components.

Create `src/components/print-button.tsx` as a client component that calls `window.print()`. The existing `print-receipt-button.tsx` may become a thin wrapper or be replaced; keep that change in the same commit as the shared button.

---

## 6. Module row services

Each service returns `FormRow[]` already filtered for the actor. The app page only merges and renders.

### 6.0 Read-only queries that must be added

The existing list services are queue-specific. They do not return every form the register needs:

| Need | What exists | What must be added |
| --- | --- | --- |
| Every acknowledgement receipt | `findAcknowledgementReceiptsByRequisition` only | `findAcknowledgementReceiptsForForms` with RF, dispatch, signer, and dates, capped and newest first |
| Every supplier receipt | `listSupplierReceiptsForOrder` only | `findSupplierReceiptsForForms` with PO, supplier, status, and dates |
| Every return | `listReturnsToReceive` and `listReturnLinesToInspect` only | `findReturnsForForms` with RDR, RF, line, condition, and dates |
| Every PR | `listOpenPurchaseRequisitionsService` only | `findPurchaseRequisitionsForForms` across all statuses |
| Every PO | `listPurchaseOrdersService` is active-only and role-gated | `findPurchaseOrdersForForms` across all statuses |
| Linked SDR read | `listSupplierDiscrepancies` enforces the write-screen `VIEWER_ROLES` | A form-specific read that applies section 4.2 instead of `VIEWER_ROLES` |
| Linked RDR read | `listDiscrepancies` is requester/approver scoped | A form-specific read that applies the anchor rule |
| Linked AR read | `listDeliveriesToAccept` is unsigned-only | A form-specific read with the signer and status |

Rules for the new queries:

- They live in the owning module's `repositories/`, take `tx`, and contain no business rules.
- They are read-only and capped at 100 newest rows per form type.
- The module service applies the visibility rule; the repository only returns rows.
- `getSupplierDiscrepancies` and `getSupplierDiscrepancy` keep their existing `VIEWER_ROLES` for the SDR screen. The form-row and print services use the new form-specific read so linked readers can see the summary they are allowed to see.
- The SDR print sheet shows the reference, PO, affected quantity, status, and agreed action. It does not show the free-text problem or internal notes to a role outside the existing `VIEWER_ROLES`.

### 6.1 Requisition

Create `src/modules/requisition/services/requisition.form-rows.service.ts`:

- `listRequisitionFormRowsService(actor)` — RF rows visible through `canViewRequisitionUtil`; reference from `formatRfNumber`; status label/tone from the existing requisition status map; `waitingForRoles` includes the assigned approver for `pending_approval`, the requester for `rejected`, and the custodian for `approved`/`awaiting_stock`.
- `listRequisitionChainRowsService(actor, requisitionId)` — the RF and AR rows for the chain table. Returns `[]` when the RF is not visible.
- `canViewRequisitionsService(actor, ids)` — batch visibility helper.
- `getRequisitionPrintService(actor, requisitionId, linkedPurchaseAccess)` — read-only RF sheet DTO.
- `getAcknowledgementReceiptPrintService(actor, acknowledgementReceiptId)` — read-only AR sheet DTO with dispatch, RF, and lines.

Add exports to `src/modules/requisition/index.ts`.

### 6.2 Purchasing

Create `src/modules/purchasing/services/purchasing.form-rows.service.ts`:

- `listPurchasingFormRowsService(actor)` — PR and PO rows.
  - Purchasing, Accounting, Custodian, Manager, and Admin see the procurement rows they already work.
  - Requester, Approver, and Delivery Operations see only PR/PO rows whose source requisition is readable.
- `listPurchaseChainRowsService(actor, requisitionId)` — PR and PO rows for the requisition chain.
- `listPurchaseOrderChainRowsService(actor, purchaseOrderId)` — source PR, PO revisions, and linked rows for the PO chain.
- `canViewPurchaseOrdersService(actor, ids)` — batch visibility helper.
- `canReadRequisitionThroughPurchaseService(actor, requisitionId)` — true when the actor can read a linked PR or PO.
- `getPurchaseRequisitionPrintService(actor, purchaseRequisitionId)` — read-only PR sheet DTO.
- `getPurchaseOrderPrintService(actor, purchaseOrderId)` — read-only PO sheet DTO with supplier, lines, totals, current version, approval, source PR/quote.

Add exports to `src/modules/purchasing/index.ts`.

### 6.3 Delivery

Create `src/modules/delivery/services/delivery.form-rows.service.ts`:

- `listDeliveryFormRowsService(actor)` — supplier receipt, SDR, AR, RDR, and return rows.
- `listDeliveryChainRowsService(actor, requisitionId)` — AR, RDR, and return rows for the requisition chain.
- `listDeliveryChainRowsForPurchaseOrderService(actor, purchaseOrderId)` — supplier receipt and SDR rows for the PO chain.
- `getSupplierDiscrepancyPrintService(actor, supplierDiscrepancyId)` — read-only SDR sheet DTO.
- `getRequesterDiscrepancyPrintService(actor, internalDiscrepancyId)` — read-only RDR sheet DTO.

The service reuses `listSupplierReceiptsForOrder`, `getSupplierReceiptDetailService`, `listSupplierDiscrepancies`, `getSupplierDiscrepancy`, `listDiscrepancies`, `listDeliveriesToAccept`, and the return services. It does not reimplement their business rules.

Add exports to `src/modules/delivery/index.ts`.

### 6.4 Inventory

Create `src/modules/inventory/services/inventory.form-rows.service.ts`:

- `listInventoryFormRowsService(actor)` — adjustment and sales deduction rows for Custodian, Manager (adjustments only), and Admin.
- `listInventoryExceptionRowsService(actor)` — low stock, incomplete balances, pending adjustments, and sales-related exceptions for the inventory roles.

Add exports to `src/modules/inventory/index.ts`.

### 6.5 Exceptions composer

Create `src/modules/delivery/services/exceptions.service.ts` because `delivery` can import inventory, requisition, and purchasing:

- `listExceptionRowsService(actor)` returns a typed `ExceptionRow[]`.
- It calls only the categories allowed by the matrix in section 7.
- It reuses the module services rather than querying foreign tables directly.
- `ExceptionRow` type lives in `src/modules/core/types/exception-row.type.ts`:
  - `key`, `category`, `severity`, `title`, `reference`, `detail`, `ownerName`, `occurredAt`, `href`, `anchorRequisitionId`, `anchorPurchaseOrderId`.

Export from `src/modules/delivery/index.ts`.

### 6.6 In-flight pipeline composer

Create `src/modules/delivery/services/in-flight.service.ts`:

- `listInFlightRowsService(actor)` returns a typed `InFlightRow[]`.
- It gets visible requisitions from `requisition.listRequisitionsForViewerService(actor)`.
- It batch-loads PR/PO stage data from `purchasing`.
- It batch-loads dispatch/AR/resolution stage data from `delivery`.
- It computes `currentOwner`, `daysInStage`, and `nextAction` from the stage values.
- `InFlightRow` type lives in `src/modules/core/types/in-flight-row.type.ts`.

Add `listRequisitionsForViewerService(actor)` to the requisition module. It applies `canViewRequisitionUtil` to all requisitions, newest first, capped at 100.

---

## 7. Screen specifications

### 7.1 `/forms` — Form register

**Access:** every role. Rows follow section 4.

**Columns:**

| Column | Content |
| --- | --- |
| Reference | `RF-2026-12-0042`, `PR-0007`, `PO-0011`, `SR-0003`, `AR-0001`, `SDR-0002`, `RDR-0004`, `RT-0001`, `ADJ-0003`, `SD-0007` |
| Type | Form type label |
| Source | Linked RF/PO reference with a link |
| Owner | Submitted/prepared/received by |
| Date | Occurred at |
| Status | Label and tone |
| Outstanding | Quantity summary or value |
| Next action | Role that currently owns the next step |
| Actions | Open (canonical or read-only sheet), Print (six forms only) |

**Filters:** `type`, `module`, `status`, `scope` (`all`, `mine`, `waiting`), `q`, `from`, `to`, `sort`, `page`.

`scope=mine` means the actor is the owner or recipient. `scope=waiting` means the actor's role is in `waitingForRoles`.

**Empty state:** "No forms match these filters."

**Composition:**

```text
app/(app)/forms/page.tsx
  requireUser()
  requisition.listRequisitionFormRowsService(actor)
  purchasing.listPurchasingFormRowsService(actor)
  inventory.listInventoryFormRowsService(actor)
  delivery.listDeliveryFormRowsService(actor)
  mergeFormRows(...)
  filterFormRows(...)
  paginateRows(...)
```

### 7.2 Related forms on requisition detail

Add a `RelatedFormsTable` under the existing detail sections in `src/app/(app)/requisitions/[requisitionId]/page.tsx`. Keep the existing timeline.

**Columns:** Stage | Form | Reference | Date | Owner | Status | Qty/Value | Open | Print.

**Stages, in order:** Request, Approval, Reservation, Purchase Request, Purchase Order, Supplier Receipt, Dispatch, Acceptance/AR, Discrepancy, Return, Fulfilment.

**Composition:**

```text
requisition.listRequisitionChainRowsService(actor, requisitionId)
purchasing.listPurchaseChainRowsService(actor, requisitionId)
delivery.listDeliveryChainRowsService(actor, requisitionId)
mergeFormRows(...)
```

The related table is a record view, not an event view. The timeline stays the event view.

### 7.3 Related forms on purchase-order detail

Add the same table to `src/app/(app)/purchasing/orders/[purchaseOrderId]/page.tsx` and, when the viewer is Accounting, to the Accounting review page if the existing page has space. The plan requires the PO detail page; the Accounting review page is optional and must not duplicate actions.

**Composition:**

```text
requisition.getRequisitionDetailService(actor, sourceRequisitionId)
purchasing.listPurchaseOrderChainRowsService(actor, purchaseOrderId)
delivery.listDeliveryChainRowsForPurchaseOrderService(actor, purchaseOrderId)
```

The table shows the source RF, source PR, PO versions, supplier receipts, and SDRs. It does not show supplier quotes as forms.

### 7.4 `/in-flight` — Requests in flight

**Access:** every role. Rows follow the RF visibility rule plus the purchase-order linked-read rule.

**Columns:**

| Column | Content |
| --- | --- |
| RF | RF number, link, urgency, requester |
| Submitted | Date and days open |
| Approval | Status and approver |
| Stock | Reserved / approved summary |
| PR | Reference and status, or "Not raised" |
| PO | Reference and status, or "Not raised" |
| Receiving | Accepted / ordered summary |
| Delivery | Dispatched / remaining summary |
| AR | Signed / pending / not prepared |
| Resolution | RDR/return status |
| Current owner | Role that owns the next step |
| Next action | Short label |
| Days in stage | From the latest status history row |

**Filters:** `stage` (`approval`, `stock`, `purchasing`, `receiving`, `delivery`, `resolution`, `done`), `urgent`, `q`, `from`, `to`, `sort`, `page`.

**Empty state:** "No requests match these filters."

**Composition:** `delivery.listInFlightRowsService(actor)`.

### 7.5 `/exceptions` — Exceptions

**Access:** every role, but the page calls only the categories in the matrix below.

| Category | Requester | Approver | Custodian | Manager | Purchasing | Accounting | Delivery Ops | Admin |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Low stock at or below reorder point | - | - | V | V | - | - | - | V |
| Incomplete stock balance | - | - | V | V | - | - | - | V |
| Pending stock adjustment | - | - | V | V | - | - | - | V |
| Open SDR | - | - | V | - | V | V cancel only | - | V |
| RDR pending resolution | O | O | V | V | - | - | V | V |
| Return awaiting inspection | O | O | V | V | - | - | V | V |
| PO pending Accounting | - | - | - | - | - | V | - | V |
| PR with uncovered demand | - | - | V | - | V | - | - | V |

`O` = only records tied to the actor's own or assigned requests.

**Columns:** Category | Severity | Record | Reference | Age | Owner | Detail | Link.

**Filters:** `category`, `severity`, `q`, `sort`, `page`.

**Composition:** `delivery.listExceptionRowsService(actor)`.

### 7.6 Print routes

Add one route per form:

| Form | Route | Sheet component |
| --- | --- | --- |
| RF | `/requisitions/[requisitionId]/print` | `requisition-form-sheet.tsx` |
| PR | `/purchasing/requisitions/[purchaseRequisitionId]/print` | `purchase-requisition-sheet.tsx` |
| PO | `/purchasing/orders/[purchaseOrderId]/print` | `purchase-order-sheet.tsx` |
| AR | `/delivery/ars/[acknowledgementReceiptId]/print` | `acknowledgement-receipt-sheet.tsx` |
| SDR | `/delivery/sdr/[supplierDiscrepancyId]/print` | `supplier-discrepancy-sheet.tsx` |
| RDR | `/delivery/rdr/[internalDiscrepancyId]/print` | `requester-discrepancy-sheet.tsx` |

Each route:

1. calls `requireUser()`;
2. calls the matching read service;
3. calls `notFound()` when the service returns `null`;
4. renders the sheet and a print button;
5. sets a page title and `print:hidden` on the button and breadcrumb area (the AppShell already hides navigation on print).

The print sheet is the linked reader's read-only view. It shows only the fields needed to identify and print the form. It never renders action buttons.

### 7.7 Navigation

Add three `AppScreen` values in `src/modules/core/types/role.type.ts`:

- `shared-forms-register` → `/forms`
- `shared-exceptions` → `/exceptions`
- `shared-requisitions-in-flight` → `/in-flight`

Add them to `sharedScreens` in `src/modules/core/services/role-access.service.ts` so every role gets them. The administrator already receives the union of all screens.

Add routes and labels to `src/modules/core/services/navigation.service.ts`:

- group `Shared`;
- labels `Forms`, `Exceptions`, `In flight`;
- add all three to `builtScreens` when their pages exist.

The dashboard currently filters out the Shared group, so it keeps its current layout. The sidebar shows the new group.

---

## 8. Phases

### Phase 0 — Checkpoint A (no code)

**Goal:** confirm section 4 (access matrix) and section 7 (screen fields) with the team before coding.

**Done when:** the team accepts the linked-read matrix and the print field list. Record any change in this file before Phase 1.

### Phase 1 — Shared foundation

**Work:**

1. Add `FormRow`, `ExceptionRow`, and `InFlightRow` types in `core`.
2. Add `src/lib/table-params.ts` and tests.
3. Add `src/components/data-table.tsx`, `table-filter-bar.tsx`, `table-pagination.tsx`.
4. Add `src/modules/core/utils/form-row.util.ts` and tests.
5. Add the six document-number formatters and tests.
6. Add the three `AppScreen` values and shared role grants. Do not add them to `builtScreens` yet.

**Done when:** unit tests pass, `npm run lint`, `npm run build`, and no page uses the new screens yet.

### Phase 2 — Module row services

**Work:**

1. Add the read-only repository queries in section 6.0.
2. Add `requisition.form-rows.service.ts` and exports.
3. Add `purchasing.form-rows.service.ts` and exports.
4. Add `inventory.form-rows.service.ts` and exports.
5. Add `delivery.form-rows.service.ts` and exports.
6. Add batch visibility helpers and `canReadRequisitionThroughPurchaseService`.
7. Add `listRequisitionsForViewerService`.
8. Add unit tests for row mapping and DB-backed tests for visibility.

**Done when:** each service returns the correct rows for every seeded role; no page is wired yet.

### Phase 3 — Document sheets and print routes

**Work:**

1. Extract `src/components/document-sheet.tsx` and `print-button.tsx`.
2. Migrate the supplier receipt sheet with no visual change.
3. Add the six print DTO read services.
4. Add the six sheet components.
5. Add the six print routes.
6. Add a print button to the requisition and PO detail pages.
7. Add DB-backed tests that a linked reader can load the sheet while a write action stays blocked.

**Done when:** each of the six forms prints an A4 sheet that matches the supplier receipt layout, and a requester can open a linked PO print sheet but cannot place the PO.

### Phase 4 — `/forms` register

**Work:**

1. Add `src/app/(app)/forms/page.tsx`.
2. Add `src/components/form-register-table.tsx`.
3. Compose the four module services and merge/filter/paginate.
4. Wire `builtScreens` and the Shared navigation entry.
5. Add empty, loading, and error states consistent with existing pages.

**Done when:** every role sees the register, the filters work from the URL, and the rows match the access matrix.

### Phase 5 — Related forms tables

**Work:**

1. Add `src/components/related-forms-table.tsx`.
2. Add the table to the requisition detail page.
3. Add the table to the PO detail page.
4. Reuse `mergeFormRows` and the shared table.
5. Add the print links.

**Done when:** one RF shows its PR, PO, receipt, AR, SDR/RDR, and return in one table; one PO shows its source RF, PR, versions, receipts, and SDRs.

### Phase 6 — `/in-flight`

**Work:**

1. Add `in-flight.service.ts` and the `InFlightRow` mapper.
2. Add `src/app/(app)/in-flight/page.tsx`.
3. Add the stage matrix table.
4. Wire `builtScreens` and navigation.
5. Add DB-backed tests for the stage values and role filtering.

**Done when:** one row per visible RF, stage columns correct for the seeded scenarios, and the filters work.

### Phase 7 — `/exceptions`

**Work:**

1. Add `exceptions.service.ts` and the `ExceptionRow` mapper.
2. Add the per-role category matrix.
3. Add `src/app/(app)/exceptions/page.tsx`.
4. Add the table.
5. Wire `builtScreens` and navigation.
6. Add DB-backed tests for each role's categories.

**Done when:** each role sees only its categories and only records it may read.

### Phase 8 — Verification and docs

**Work:**

1. Run `npm run lint`, `npm run test:run`, and `npm run build`.
2. Run the new DB-backed suites against local PostgreSQL 18 with `TEST_DATABASE_URL`.
3. Click through every role in the browser:
   - open `/forms`, `/exceptions`, `/in-flight`;
   - open a linked PO print sheet as a requester;
   - confirm a blocked write still shows a form error and writes an audit row;
   - print each of the six sheets and check the A4 layout.
4. Add QA entries to `docs/QA_CHECKLIST.md`.
5. Add the linked-read rule and register to `docs/BUSINESS_RULES.md` if the team wants a rule id; otherwise record it in this plan only.
6. Update the main screens table in `docs/PLAN.md` section 8.
7. Update `docs/PHASE_CHECKLIST.md` with the verification status.

**Done when:** all checks pass locally and the docs are synchronized. Deployed-site QA stays a separate item, as with the existing phases.

---

## 9. File manifest

### Create

**Shared UI and helpers**

- `src/components/data-table.tsx`
- `src/components/table-filter-bar.tsx`
- `src/components/table-pagination.tsx`
- `src/components/document-sheet.tsx`
- `src/components/print-button.tsx`
- `src/components/form-register-table.tsx`
- `src/components/related-forms-table.tsx`
- `src/lib/table-params.ts`
- `src/lib/table-params.test.ts`

**Core types and utilities**

- `src/modules/core/types/form-row.type.ts`
- `src/modules/core/types/exception-row.type.ts`
- `src/modules/core/types/in-flight-row.type.ts`
- `src/modules/core/utils/form-row.util.ts`
- `src/modules/core/utils/form-row.util.test.ts`

**Requisition**

- `src/modules/requisition/repositories/requisition.form-row.repository.ts`
- `src/modules/requisition/utils/ar-number.util.ts`
- `src/modules/requisition/utils/ar-number.util.test.ts`
- `src/modules/requisition/services/requisition.form-rows.service.ts`
- `src/modules/requisition/services/requisition.form-rows.service.test.ts`
- `src/modules/requisition/components/requisition-form-sheet.tsx`
- `src/modules/requisition/components/acknowledgement-receipt-sheet.tsx`
- `src/app/(app)/requisitions/[requisitionId]/print/page.tsx`

**Purchasing**

- `src/modules/purchasing/repositories/purchasing.form-row.repository.ts`
- `src/modules/purchasing/services/purchasing.form-rows.service.ts`
- `src/modules/purchasing/services/purchasing.form-rows.service.test.ts`
- `src/modules/purchasing/components/purchase-requisition-sheet.tsx`
- `src/modules/purchasing/components/purchase-order-sheet.tsx`
- `src/app/(app)/purchasing/requisitions/[purchaseRequisitionId]/print/page.tsx`
- `src/app/(app)/purchasing/orders/[purchaseOrderId]/print/page.tsx`

**Inventory**

- `src/modules/inventory/utils/form-number.util.ts`
- `src/modules/inventory/utils/form-number.util.test.ts`
- `src/modules/inventory/services/inventory.form-rows.service.ts`
- `src/modules/inventory/services/inventory.form-rows.service.test.ts`

**Delivery**

- `src/modules/delivery/repositories/delivery.form-row.repository.ts`
- `src/modules/delivery/utils/discrepancy-number.util.ts`
- `src/modules/delivery/utils/discrepancy-number.util.test.ts`
- `src/modules/delivery/utils/return-number.util.ts`
- `src/modules/delivery/utils/return-number.util.test.ts`
- `src/modules/delivery/services/delivery.form-rows.service.ts`
- `src/modules/delivery/services/delivery.form-rows.service.test.ts`
- `src/modules/delivery/services/exceptions.service.ts`
- `src/modules/delivery/services/exceptions.service.test.ts`
- `src/modules/delivery/services/in-flight.service.ts`
- `src/modules/delivery/services/in-flight.service.test.ts`
- `src/modules/delivery/components/supplier-discrepancy-sheet.tsx`
- `src/modules/delivery/components/requester-discrepancy-sheet.tsx`
- `src/app/(app)/delivery/ars/[acknowledgementReceiptId]/print/page.tsx`
- `src/app/(app)/delivery/sdr/[supplierDiscrepancyId]/print/page.tsx`
- `src/app/(app)/delivery/rdr/[internalDiscrepancyId]/print/page.tsx`

**Routes**

- `src/app/(app)/forms/page.tsx`
- `src/app/(app)/exceptions/page.tsx`
- `src/app/(app)/in-flight/page.tsx`

### Modify

- `src/modules/core/types/role.type.ts` — three new screens.
- `src/modules/core/services/role-access.service.ts` — shared grants.
- `src/modules/core/services/navigation.service.ts` — routes and `builtScreens`.
- `src/modules/core/index.ts` — export new types and helpers.
- `src/modules/requisition/index.ts` — export new services and formatter.
- `src/modules/purchasing/index.ts` — export new services and chain helpers.
- `src/modules/inventory/index.ts` — export new services and formatters.
- `src/modules/delivery/index.ts` — export new services and formatters.
- `src/app/(app)/requisitions/[requisitionId]/page.tsx` — related forms and print button.
- `src/app/(app)/purchasing/orders/[purchaseOrderId]/page.tsx` — related forms and print button.
- `src/modules/delivery/components/supplier-receipt-sheet.tsx` — use the shared document layout.
- `src/modules/delivery/components/print-receipt-button.tsx` — use the shared print button or remove it.
- `docs/QA_CHECKLIST.md` — new QA items.
- `docs/PLAN.md` — main screens table.
- `docs/PHASE_CHECKLIST.md` — verification status.

**Do not modify:** `src/db/schema/`, `drizzle/`, `document_attachments`, `notifications`, stock services, or any write service.

---

## 10. Test plan

### 10.1 Unit tests

| Test | What it proves |
| --- | --- |
| `table-params.test.ts` | Page bounds, allowed sort keys, URL rebuilding, invalid filters fall back safely. |
| `form-row.util.test.ts` | Merge dedupes by key, newest first; filters by type/scope/date/search; pagination; no mutation. |
| `ar-number.util.test.ts` | `AR-0001` formatting. |
| `discrepancy-number.util.test.ts` | `SDR-0001`, `RDR-0001` formatting. |
| `return-number.util.test.ts` | `RT-0001` formatting. |
| `form-number.util.test.ts` | `ADJ-0001`, `SD-0001` formatting. |
| Row mapper tests | Status label/tone, owner, source reference, quantity/value summary, `href` vs `printHref`, `waitingForRoles`. |

### 10.2 DB-backed tests

Run against local PostgreSQL 18 with `TEST_DATABASE_URL`. Never point `TEST_DATABASE_URL` at the hosted Supabase project.

| Test | What it proves |
| --- | --- |
| `requisition.form-rows.service.test.ts` | Requester sees own RF; approver sees assigned RF; custodian/manager see all; delivery sees only delivery states; purchasing/accounting do not see an unlinked RF. |
| `purchasing.form-rows.service.test.ts` | Purchasing/Accounting see PR/PO; requester sees only the PR/PO linked to their RF; custodian/manager see the procurement chain; another requester sees nothing. |
| `inventory.form-rows.service.test.ts` | Only custodian/manager/admin see adjustments; only custodian/admin see sales deductions. |
| `delivery.form-rows.service.test.ts` | Receipt, AR, SDR, RDR, and return rows follow the anchor rule; SDR notes are not exposed to roles that previously could not read them beyond the summary. |
| `exceptions.service.test.ts` | Each role receives only the categories in section 7.5. |
| `in-flight.service.test.ts` | Stage values, current owner, days in stage, and role filtering. |
| Print access tests | A linked requester can load the PO/PR/AR/SDR/RDR sheet; the same requester still gets `BlockedActionError` from the matching write service. |

### 10.3 Manual QA

Add to `docs/QA_CHECKLIST.md`:

- **QA-FRM-01** — each role opens `/forms` and sees the expected row set.
- **QA-FRM-02** — a requester opens a linked PO print sheet but cannot place the PO.
- **QA-FRM-03** — `/forms` filters survive a page refresh and a copied URL.
- **QA-REL-01** — the requisition detail chain shows RF, PR, PO, receipt, AR, SDR/RDR, and return in order.
- **QA-REL-02** — the PO detail chain shows the source RF, PR, versions, receipts, and SDRs.
- **QA-INF-01** — `/in-flight` shows one row per visible RF with the correct stage and owner.
- **QA-EXC-01** — each role sees only its exception categories.
- **QA-PRT-01** — print each of the six sheets and check the A4 layout, document number, lines, totals, and signature block.
- **QA-PRT-02** — printing never shows the sidebar, filters, or action buttons.

---

## 11. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Linked read exposes a note a role should not see | The register and print sheet show summary fields only. SDR/RDR problem text follows the existing viewer rules; a role that previously could not read the full report sees only the reference, status, and affected quantity. Add a test. |
| Cross-role linked read is mistaken for new write permission | Every sheet is read-only. The plan adds no action. DB tests assert the matching write service still blocks. |
| N+1 queries across modules | Batch helpers return `Set<number>`; register and in-flight cap each module at 100 rows and page at 25. |
| Four row services duplicate status labels | Label/tone mapping lives in one pure util per module; row services call it. Reuse the existing status maps where they exist. |
| Existing list services are queue-specific and miss closed, signed, or historical rows | Section 6.0 lists the new read-only repository queries. Add them first, test the all-status case, and do not overload the write-screen list services. |
| Print sheets drift from the source record | Sheets read the existing DTOs and derive totals with the existing money/quantity helpers. They do not store a second copy. |
| Route collision with `/requisitions/[requisitionId]` | Next resolves the static `print` segment before the dynamic id; add a manual check and a route test. |
| Next 16 caching and `searchParams` behavior | Follow the existing page patterns (`await params`, `await searchParams`, `instant = false` where the page reads the signed-in user at request time). Read the bundled Next 16 docs before implementation, as `AGENTS.md` requires. |
| Role matrix drifts in code and docs | Section 4.2 is the source of truth; DB tests assert it. Any change updates the table and the tests in the same commit. |
| Scope creep into attachments or a form builder | Section 2 item 20 is explicit. Start a separate plan for those. |

---

## 12. Commit and PR sequence

Use Conventional Commits, lowercase imperative, no trailing period. Do not push or open a PR unless asked. When a PR is opened, use [PULL_REQUEST_TEMPLATE.md](PULL_REQUEST_TEMPLATE.md).

The sequence is grouped into seven PRs. Each commit stays small enough to review and bisect: tests land with the code they test, no commit leaves a link to a missing route, and no commit bundles another module's work.

### PR 1 — `feat/forms-foundation`

1. `feat(core): add form row and exception row types`
2. `feat(core): add shared data table`
3. `feat(core): add table filter and pagination`
4. `feat(core): add table parameter parsing` (with tests)
5. `feat(core): add form row merge and filter helpers` (with tests)
6. `feat(forms): add document number formatters` (AR, SDR, RDR, RT, ADJ, SD; with tests)
7. `feat(core): register shared form screens` (screen IDs and role grants only; do not mark them built)

### PR 2 — `feat/forms-requisition-inventory-rows`

1. `feat(requisition): add read-only form row queries` (with query tests)
2. `feat(requisition): add form row service` (with mapper tests and export)
3. `feat(requisition): add batch visibility helper`
4. `feat(requisition): add viewer requisition list`
5. `feat(inventory): add form row service` (with mapper tests and export)
6. `feat(inventory): add exception row service` (with tests)

### PR 3 — `feat/forms-purchasing-delivery-rows`

1. `feat(purchasing): add read-only form row queries`
2. `feat(purchasing): add batch visibility helpers`
3. `feat(purchasing): add form row service` (with mapper tests)
4. `feat(purchasing): add purchase chain service`
5. `feat(delivery): add read-only form row queries`
6. `feat(delivery): add form row service` (with mapper tests)
7. `feat(delivery): add chain services`

### PR 4 — `feat/forms-print-procurement`

1. `refactor(ui): extract document sheet layout`
2. `refactor(delivery): move supplier receipt onto shared sheet`
3. `feat(requisition): add RF print read service and route`
4. `feat(requisition): add AR print read service and route`
5. `feat(purchasing): add PR print read service and route`
6. `feat(purchasing): add PO print read service and route`

### PR 5 — `feat/forms-print-delivery`

1. `feat(delivery): add SDR print read service and route`
2. `feat(delivery): add RDR print read service and route`

PR 5 stays separate from PR 4 so the delivery sheets can be reviewed without the procurement sheets.

### PR 6 — `feat/forms-register-and-chains`

1. `feat(forms): add form register table`
2. `feat(forms): add /forms page` (wire the screen and navigation entry)
3. `feat(forms): add related forms table`
4. `feat(forms): add related forms to requisition detail`
5. `feat(forms): add related forms to purchase order detail`

The register and related-forms commits depend on PR 4 and PR 5, because their links must point to existing print sheets.

### PR 7 — `feat/forms-in-flight-exceptions`

1. `feat(forms): add in-flight row service` (with tests)
2. `feat(forms): add /in-flight page` (wire the screen and navigation entry)
3. `feat(exceptions): add exception row service` (with tests)
4. `feat(exceptions): add /exceptions page` (wire the screen and navigation entry)
5. `docs(forms): document the linked-read access model`
6. `docs(qa): add forms access checks`

If review load is high, split PR 7 into `feat/forms-in-flight` (commits 1–2) and `feat/forms-exceptions` (commits 3–6).

### Commit rules

- Each commit must pass `npm run lint && npm run test:run && npm run build`.
- Unit tests belong in the commit that adds the mapper, formatter, or helper.
- DB-backed visibility tests belong in the commit that adds the service.
- Do not add a late `test(forms)` commit; it hides which change a failure belongs to.
- Add a screen to `builtScreens` only when its page exists in the same commit.
- Do not mark the plan done until the definition of done in section 13 is met.

---

## 13. Definition of done

- `/forms`, `/exceptions`, and `/in-flight` exist in the Shared sidebar group for every role.
- The form register lists all ten form types and filters by type, status, scope, date, and search.
- A requester can open the PR, PO, supplier receipt, AR, SDR, RDR, and return linked to their own RF, read-only.
- A requester still cannot place a PO, approve a PO, receive goods, sign another person's AR, or resolve an RDR.
- The requisition detail and PO detail each show a related-forms chain table.
- `/in-flight` shows one row per visible requisition with the stage matrix and current owner.
- `/exceptions` shows only the categories allowed for the signed-in role.
- RF, PR, PO, AR, SDR, and RDR print as A4 sheets matching the supplier receipt layout.
- No new database table, column, or migration.
- `npm run lint`, `npm run test:run`, and `npm run build` pass.
- The new DB-backed suites pass against local PostgreSQL 18.
- `docs/QA_CHECKLIST.md`, `docs/PLAN.md`, and `docs/PHASE_CHECKLIST.md` are updated.

---

## 14. Deliberate non-goals

- One table per form. The existing normalized tables stay the source of truth.
- A generic form builder or configurable fields.
- A document register or a change to `document_attachments`.
- A dashboard work queue. The Shared sidebar group is the entry point.
- Server-side PDF generation, email, or third-party integration.
- Requisition header cancellation or release of unused reservations. Those remain the accepted prototype limits recorded in `docs/BUSINESS_RULES.md`. Reorder PR creation is not a limit: it is built with the low-stock review (`feat/inventory-low-stock-reorder`, BR-IN-44 and BR-PU-02).
- Deployed-site QA and hosted migrations. Those stay separate, as with the existing phases.
