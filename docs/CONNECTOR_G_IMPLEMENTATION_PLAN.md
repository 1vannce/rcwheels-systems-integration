# Connector G Implementation Plan

**Status:** Implemented locally; deployed QA pending.

**Date:** 2026-12-02.

**Base branch:** `main`.

**Base commit:** `b18e8e2 Merge pull request #100 from 1vannce/feat/requisition-timeline`, plus the `feat/connector-g-demand-review` branch.

**Scope:** Close the remaining Connector G gaps: make the Purchasing demand review visible, route the handoff correctly, show SDR cancellation context in Accounting review, and let Purchasing Staff cancel dead purchase requests.

**Decision already made for this plan:** dead demand is closed by a **manual PR cancellation** by Purchasing Staff. The cancelled PO balance still reopens the PR automatically; the manual step only closes a PR that no longer needs to be bought.

**Removed from the earlier plan:** there is no test-database setup phase. The project environment already provides the database used by the DB-backed tests. Run the suite in that environment and never point `TEST_DATABASE_URL` at the hosted Supabase project.

| Phase | Status | Local commit | Result |
| --- | --- | --- | --- |
| GAP-1 | Implemented | `e8c9714` | PR queue shows committed and remaining quantity, highlights uncovered demand, and marks reopened PRs. |
| GAP-2 | Implemented | `b602008` | Reopened PRs notify `purchasing_staff` with `purchase_requisition_reopened`, routing to the PR queue with `Review demand`. |
| GAP-3 | Implemented | `5e912bf` | Accounting review shows agreed SDR cancel context and prefills the cancellation reason. |
| GAP-4 | Implemented | `6fea6fd` | Purchasing Staff can cancel a dead open PR with a reason, audit row, Custodian notification, and active/draft PO guard. |
| Follow-up | Implemented | `5ac7a80` | Reopened timestamps are mapped to `Date` in the PR queue. |

The code-only scope is complete. The deployed-site click-through remains pending; `TEST_DATABASE_URL` was empty in this workspace, so the DB-backed suites were run against an isolated local PostgreSQL 18 cluster.

---

## 1. Current state

Connector G already works at the service level:

```text
Accounting cancels a PO balance
  → cancelled_qty = ordered − accepted per line
  → PO becomes Closed if anything was accepted, otherwise Cancelled
  → PR coverage is recalculated in the same transaction
  → PR returns to Open when committed quantity < requested quantity
  → audit rows: purchase_order.cancel_balance, purchase_requisition.reopen
  → Purchasing Staff are notified
  → requisition status is untouched
  → no stock movement is posted
```

The existing implementation lives in:

- `src/modules/purchasing/services/purchase-order.cancel.service.ts`
- `src/modules/purchasing/services/purchase-order.review-context.service.ts`
- `src/modules/purchasing/services/purchase-requisition.coverage.service.ts`
- `src/modules/purchasing/services/purchase-requisition.cancel.service.ts`
- `src/modules/purchasing/components/cancel-purchase-order-balance-form.tsx`
- `src/modules/purchasing/components/cancel-purchase-requisition-modal.tsx`
- `src/modules/purchasing/components/purchase-requisition-queue.tsx`
- `src/modules/core/utils/notification-href.util.ts`
- `src/modules/delivery/services/supplier-discrepancy.service.ts`

What was missing was not the cancellation rule, but the quality of the handoff and the ability to close a PR whose demand had died. All four gaps are now implemented; the status table at the top maps each one to its commit.

## 2. Scope and non-goals

**In scope**

1. Show committed and uncovered quantities on the Purchasing PR queue.
2. Mark a reopened PR as reopened after a balance cancellation.
3. Route the Purchasing notification to the PR queue, not the cancelled PO.
4. Show the SDR cancel request on the Accounting review page.
5. Add a manual PR cancellation action for Purchasing Staff.

**Out of scope**

- Requisition header cancellation and release of unused reservations (`C3`, `C9`). Manual PR cancellation closes the PR side only; the requisition remains `Awaiting Stock` if its demand is abandoned. Record this as an accepted prototype limit.
- Reorder PR creation (`C4`).
- A separate demand-review table. The reopened PR is the demand review.
- Any change to stock posting, reservation, or dispatch.
- Any change that cancels a PO automatically.
- GitHub operations, pushing, or pull-request creation.

**No migration is required.** PR `Cancelled` already exists in the enum, and cancellation metadata is recorded in `audit_log`.

## 3. Gap-to-phase map

| Gap | Phase | Outcome |
| --- | --- | --- |
| 3.1 The PR queue shows requested quantity, not uncovered demand | GAP-1 | Purchasing can see committed and remaining quantity in the queue |
| 3.3 A reopened PR looks like any other open PR | GAP-1 | Reopened PRs carry a visible marker |
| 3.2 The notification opens the cancelled PO, not the PR queue | GAP-2 | The notification opens the demand review |
| 3.4 Accounting review has no SDR cancellation context | GAP-3 | Accounting sees the SDR number, quantity, and reason before cancelling |
| 3.5 Dead PR demand cannot be closed | GAP-4 | Purchasing Staff can cancel an open PR that has no active PO, with a reason and audit |

## 4. Phase GAP-1 — Demand review visibility

### Goal

Make the reopened PR self-explanatory. A Purchasing Staff member should see how much of the original request is covered and how much remains to be bought, without opening the PO editor.

### Implementation

1. **Types** in `src/modules/purchasing/types/purchasing.dto.ts`
   - Add `committedQty` and `remainingQty` to `PurchaseRequisitionLineDto`.
   - Add `reopenedAt: Date | null` to `PurchaseRequisitionDto`.
   - Add `activePurchaseOrderCount: number` only if GAP-4 needs it; otherwise keep GAP-4’s cancellation fields in GAP-4.

2. **Repository** in `src/modules/purchasing/repositories/purchase-requisition.repository.ts`
   - Extend `findOpenPurchaseRequisitions` to calculate coverage per line in one batch, using the same statuses and formulas as `findPurchaseRequisitionCoverage`:
     - committed = `ordered − cancelled` for `approved`, `placed`, `partially_received`, and `closed` POs.
     - remaining = `max(requested − committed, 0)`.
   - Add a small query for the latest `purchase_requisition.reopen` audit row per PR:
     - `entity_type = 'purchase_requisitions'`
     - `action = 'purchase_requisition.reopen'`
     - `max(occurred_at)` grouped by `entity_id`.
   - Do not run one coverage query per PR. The queue limit is 100, but the batch query should stay one aggregate plus one audit query.

3. **UI** in `src/modules/purchasing/components/purchase-requisition-queue.tsx`
   - Show `Committed` and `Remaining` per line, or a compact “x remaining” marker beside the requested quantity.
   - Highlight a PR whose `remainingQty > 0`.
   - Show a “Reopened after cancellation” badge when `reopenedAt !== null`.
   - Keep the source request reference as text. Purchasing Staff cannot open the requisition detail screen.

4. **Tests**
   - Extend `src/modules/purchasing/services/purchase-requisition.service.test.ts` or the coverage test:
     - queue returns the correct committed and remaining quantity after a partial receipt and balance cancellation;
     - queue returns `remainingQty = 0` when accepted quantity already meets the request;
     - reopened PR has a non-null `reopenedAt`.
   - If a pure formatting helper is extracted, add a unit test for the badge/quantity display logic.

### Acceptance

- QA-PU-06 step 2 shows the reopened PR with the uncovered quantity, not only the original requested quantity.
- QA-PU-11 success factor “committed and uncovered quantities are correct” is observable from the PR queue.
- A reopened PR is visually distinguishable from an ordinary open PR.

### PR handoff

- **Branch:** `feat/connector-g-demand-review`
- **PR title:** `feat(purchasing): show uncovered demand on reopened purchase requests`
- **PR body:** provided in the conversation. Do not create a separate PR body file.

---

## 5. Phase GAP-2 — Notification routing to the demand review

### Goal

When Accounting cancels a PO balance and a PR reopens, the Purchasing notification must open the PR queue where the demand review happens.

### Implementation

1. **Service** in `src/modules/purchasing/services/purchase-order.cancel.service.ts`
   - After `refreshPurchaseRequisitionCoverage`, split the notification:
     - If `openPurchaseRequisitionIds.length > 0`, notify `purchasing_staff` with type `purchase_requisition_reopened`.
     - Message: include the cancelled PO and the reopened PR IDs, and state that the PR queue holds the uncovered demand.
     - If no PR reopened, keep `purchase_order_balance_cancelled`.
   - Keep the existing audit details and the policy that no stock, requisition, or PO balance other than this one changes.

2. **Notification routing** in `src/modules/core/utils/notification-href.util.ts`
   - `purchase_requisition_reopened` already classifies as `purchase_requisition` because of the prefix. Confirm it routes to `/purchasing/requisitions`.
   - Add an action label for `purchase_requisition_reopened`: `Review demand` (or `View PR`).
   - Do not use the notification’s `requisitionId` for this type. The action is on the PR queue, not the RF detail.

3. **Tests**
   - `src/modules/purchasing/services/purchase-order.cancel.service.test.ts`:
     - PR reopening produces `purchase_requisition_reopened` and lists the PR.
     - A cancellation where coverage stays complete produces `purchase_order_balance_cancelled`.
   - `src/modules/core/utils/notification-href.util.test.ts`:
     - new type routes to `/purchasing/requisitions`;
     - label is `Review demand`.

### Acceptance

- QA-PU-06 step 2 can be reached by clicking the Purchasing notification.
- The notification never opens a cancelled PO when the action is a PR demand review.
- The notification tests cover both branches: PR reopened and no PR reopened.

### PR handoff

- **Branch:** `fix/connector-g-notification-route`
- **PR title:** `fix(purchasing): route balance-cancellation notices to the PR queue`
- **PR body:** provided in the conversation. Do not create a separate PR body file.

---

## 6. Phase GAP-3 — SDR cancellation context in Accounting review

### Goal

When Purchasing Staff agree a `cancel` commitment on an SDR, Accounting should see that request on the PO review page instead of inferring it from a notification.

### Implementation

1. **Repository** in `src/modules/purchasing/repositories/purchase-order.repository.ts`
   - Add `findOpenSdrCancelRequests(tx, purchaseOrderId)`.
   - Join `supplier_discrepancies` and `supplier_commitments` to the PO lines.
   - Return SDR ID, affected quantity, committed quantity, problem, commitment status, and expected date.
   - Filter to SDRs with `status = 'agreed'` and `agreed_action = 'cancel'`.
   - This is a schema-level read; do not import the delivery module’s repository or service.

2. **Types and service**
   - Add `PurchaseOrderSdrCancelRequestDto` to `src/modules/purchasing/types/purchasing.dto.ts`.
   - Add `cancelRequests` to `PurchaseOrderReviewContextDto`.
   - Load it in `getPurchaseOrderReviewContextService`.

3. **UI**
   - In `src/modules/purchasing/components/purchase-order-review-detail.tsx`, render a banner above the cancel form when `cancelRequests.length > 0`.
   - Show the report number, affected quantity, and supplier commitment.
   - Pass a default cancellation reason to `CancelPurchaseOrderBalanceForm`, for example `Supplier will not deliver the remaining balance (SDR #4).`
   - Keep the reason editable and required.

4. **Tests**
   - `src/modules/purchasing/services/purchase-order.review-context.service.test.ts`: agreed cancel SDR appears in the context for the correct PO.
   - Confirm a replace or credit commitment does not appear.
   - Confirm another PO’s SDR does not leak into the context.

### Acceptance

- QA-SR-07 steps 4–5 can be completed from the Accounting review page.
- Accounting sees the SDR reference and affected quantity before submitting the cancellation.
- No SDR status changes from this page; the existing resolve rule remains the only way to close the SDR.

### PR handoff

- **Branch:** `feat/connector-g-sdr-context`
- **PR title:** `feat(purchasing): show SDR cancellation context in Accounting review`
- **PR body:** provided in the conversation. Do not create a separate PR body file.

---

## 7. Phase GAP-4 — Manual PR cancellation for dead demand

### Goal

Give Purchasing Staff a controlled way to close an open PR that no longer needs buying, so it cannot create a new PO after a balance cancellation or a dead request.

### Rules

A PR can be cancelled only when all of these are true:

1. The actor is `purchasing_staff`.
2. The PR exists and is currently `open`.
3. A reason of at least three characters is recorded.
4. No linked PO is in `pending_approval`, `for_revision`, `approved`, `placed`, or `partially_received`.

Closed and cancelled POs do not block cancellation. If a draft or active PO exists, Purchasing must discard, cancel, or settle it first. Cancelling a PR never cancels a PO, a requisition, or stock.

**Important limit:** this closes the PR side of dead demand. It does not cancel the requisition. The requisition remains `Awaiting Stock` until a separate requisition-cancellation feature is built (`C3`/`C9`). State this in the confirmation copy and the demo guide.

### Implementation

1. **Schema and DTO**
   - Add `CancelPurchaseRequisitionDto` with `purchaseRequisitionId` and `reason` to `src/modules/purchasing/schemas/purchase-requisition.dto.ts`.
   - No migration: `purchase_requisition_status` already includes `cancelled`.

2. **Repository**
   - Extend `setPurchaseRequisitionStatus` to accept `cancelled`, or add `cancelPurchaseRequisition(tx, id)`.
   - Add `findLinkedPurchaseOrderStatuses(tx, purchaseRequisitionId)`.
   - Add the active/draft check as a repository read, then enforce the rule in the service.

3. **Service**
   - Add `cancelPurchaseRequisitionService(actor, dto)` in `src/modules/purchasing/services/purchase-requisition.cancel.service.ts`.
   - Use `runBusinessEvent` so the row lock, status change, audit row, and notification commit together.
   - Lock the PR header with `lockPurchaseRequisitionForOrder`.
   - Block missing, covered, and already-cancelled PRs with a clear message.
   - Block a PR with any linked PO in the five active/draft states. Tell the actor to discard or settle that PO first.
   - Read coverage and include the remaining quantity per line in the audit details.
   - Record `purchase_requisition.cancel` in `audit_log`.
   - Notify `inventory_custodian` with type `purchase_requisition_cancelled`. If the PR has a source requisition line, include its `requisitionId` so the Custodian can open the request.
   - Do not change the requisition, any PO, or any stock balance.

4. **Action**
   - Add `src/modules/purchasing/actions/action.cancel-purchase-requisition.ts`.
   - Follow the existing action shape: `requireRole(["purchasing_staff"], "purchase_requisition.cancel")`, Zod parse, one service call, `revalidatePath("/purchasing/requisitions")`, and the relevant requisition path when available.
   - Return the standard `ActionResult`.

5. **UI**
   - Add a compact “Cancel PR” action to each eligible row in `purchase-requisition-queue.tsx`.
   - Use a dialog or inline confirmation with a required reason and copy that states:
     - the PR will leave the purchasing queue;
     - no PO, requisition, or stock changes;
     - an existing draft or active PO must be settled first.
   - Add `canCancel` and a short `cancelBlockedReason` to the PR DTO so the button is not shown for blocked rows. Recheck the rule on the server.

6. **Notification routing**
   - `purchase_requisition_cancelled` must not send the Custodian to the now-empty PR queue.
   - In `getNotificationHref`, special-case this type: if `requisitionId` is present, open `/requisitions/{id}`; otherwise open `/purchasing/requisitions`.
   - Add the action label `View request`.

7. **Tests**
   - New DB-backed `purchase-requisition.cancel.service.test.ts`:
     - cancels an open PR with no linked PO; status becomes `cancelled`; audit row exists; Custodian notified.
     - blocks a covered PR and an already-cancelled PR.
     - blocks a non-Purchasing role.
     - blocks a short reason.
     - blocks when a draft PO exists; passes after the draft is discarded.
     - blocks when an approved/placed/partially received PO exists.
     - allows cancellation when linked POs are only closed or cancelled.
     - does not change requisition status, PO status, or stock balances.
   - `notification-href.util.test.ts`: cancelled PR routes to the source request when present, otherwise to the PR queue.
   - Update `purchase-requisition.service.test.ts` only if the queue shape changes.

### Acceptance

- A dead PR can be closed with a reason and is removed from the open PR queue.
- The action is blocked while a PO still needs a decision, discarding, cancellation, or receiving.
- No PO, requisition, or stock change happens.
- C21 (`PR Cancelled` unreachable) is resolved.
- The residual limit is documented: RF header cancellation remains unreachable (`C3`/`C9`).

### PR handoff

- **Branch:** `feat/connector-g-pr-cancel`
- **PR title:** `feat(purchasing): let Purchasing Staff cancel dead purchase requests`
- **PR body:** provided in the conversation. Do not create a separate PR body file.

---

## 8. Release verification

Run these after all four phases are implemented. This is a checklist, not a separate phase.

- [x] `npm run lint` passes.
- [x] `npm run test:run` passes with none of the Connector G tests skipped (420/420 against an isolated local PostgreSQL 18 database; the workspace `TEST_DATABASE_URL` was empty).
- [x] `npm run build` passes.
- [ ] Local browser: RF → shortage PR → PO → Accounting approve → place → partial receipt → Accounting cancel balance.
- [x] The reopened PR shows the correct committed and remaining quantity and the reopened marker (DB-backed test).
- [x] The Purchasing notification opens the PR queue (notification-routing tests).
- [x] The requisition remains `Awaiting Stock`; stock is unchanged (DB-backed test).
- [x] A second cancellation is blocked and audited (DB-backed test).
- [x] Non-Accounting roles are blocked and audited (DB-backed test).
- [x] SDR cancel commitment → Accounting review shows the SDR context → cancel → SDR can resolve (context and service tests).
- [x] A dead PR can be cancelled only after its draft/active POs are settled (DB-backed test).
- [ ] Deployed-site run of QA-PU-06, QA-PU-11, QA-SR-07, and scenario 7 passes.
- [ ] `docs/PHASE_CHECKLIST.md` Connector G item is ticked only after the deployed checks pass. The implementation item is ticked; deployed QA is still outstanding.
- [x] `docs/qa/03-purchasing.md`, `docs/qa/TRACEABILITY.md`, and `docs/qa/CONFLICTS.md` are updated for the current `main` baseline.
- [x] C21 is marked resolved. C3/C9 remain accepted prototype limits.

## 9. Risks and blockers

| Risk | Effect | Mitigation |
| --- | --- | --- |
| No RF header cancellation (`C3`/`C9`) | Manual PR cancellation closes the PR, but the RF still shows `Awaiting Stock` | State the limit in the demo guide; do not claim scenario 7’s RF-cancellation branch is complete |
| Manual cancellation is human judgment | Purchasing could close a PR whose demand is still real | Require a reason; block while a draft or active PO exists; keep the audit row |
| Draft/active PO check | Users may not understand why cancellation is blocked | Return a message naming the blocking PO and the action needed |
| Notification type change | Existing tests and notification routing may break | Update the cancel-service and href tests in the same phase |
| QA docs baseline is stale | Testers may use outdated expectations | Rebase the QA docs on `main` before the release run |
| Seed has no PR/PO chain | The G path cannot be demoed without manual setup | Add the chain through the UI or a deterministic QA fixture; do not alter production data |
| Cross-module schema read | GAP-3 reads delivery tables from a purchasing repository | Tables live in `src/db/schema/`; do not import the delivery module or its repository |
| No new migration | Status and audit already exist | Keep the change code-only; do not add a migration |

## 10. Suggested PR sequence

| Order | Phase | Branch | Depends on |
| --- | --- | --- | --- |
| 1 | GAP-1 | `feat/connector-g-demand-review` | `main` |
| 2 | GAP-2 | `fix/connector-g-notification-route` | GAP-1 (for queue context and tests) |
| 3 | GAP-3 | `feat/connector-g-sdr-context` | `main`; can run in parallel with GAP-2 |
| 4 | GAP-4 | `feat/connector-g-pr-cancel` | GAP-1 (DTO and queue UI) |

Merge each PR before starting a dependent phase. Do not stack branches unless the team explicitly agrees.

## 11. Commit guidance

Use Conventional Commits, lowercase, imperative, no trailing period:

- `feat(purchasing): show uncovered demand in the pr queue`
- `fix(purchasing): route balance-cancellation notices to the pr queue`
- `feat(purchasing): show sdr cancellation context in accounting review`
- `feat(purchasing): cancel purchase requests with no active purchase order`
- `test(purchasing): cover connector g demand review and pr cancellation`
- `docs(purchasing): close out connector g gaps`

Keep formatting-only changes out of these commits.
