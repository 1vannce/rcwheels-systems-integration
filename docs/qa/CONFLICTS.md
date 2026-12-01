# QA conflict register

Document, flowchart, proposal, and code conflicts found while building the QA suite. `Proposal_Revised.pdf` wins unless a later team decision is explicitly final in `PLAN.md` section 3. A conflict is not closed by editing the QA expectation; it is closed by a code fix, a superseding decision, or an accepted prototype limit.

**Baseline:** `b18e8e2` plus the 2026-12-02 Connector G working tree. **Owner:** QA lead until assigned. **Review:** every release.

## Status values

| Status | Meaning |
|---|---|
| Open | Conflict confirmed; code differs from the expected behavior |
| Accepted limit | Team accepts the prototype deviation and states it in the demo guide |
| Planned | Expected behavior is in a later phase; no code yet |
| Resolved | Code, document, or decision now agree |
| Not a conflict | Sources differ only in wording or placement |

---

## Register

| ID | Conflict | Sources | Code today | Expected (proposal wins) | QA effect | Default | Status |
|---|---|---|---|---|---|---|---|
| C1 | Stock is checked before approval in the proposal and requisition flowchart; code approves first, then Inventory checks | Proposal §2 steps 3–5; `Requisition.svg`; `BUSINESS_RULES.md` §3 Mermaid; `requisition.approve` then `reserve` | Approval sets Approved; Custodian checks and reserves afterwards | Stock check and shortage notice occur before the approver decision; both sufficient and shortage requests still go to approval | Notification order, Awaiting Stock timing, and the RF status sequence differ | Test the proposal order as primary; also record the code path as an alternate; log a defect | Open |
| C2 | Manager sets For Delivery; code lets the Custodian set it while preparing the AR | Proposal §3 step 4; decision 5; `Inventory.svg`; `requisition.prep-AR` | Custodian prepares the AR and sets `for_delivery` | Inventory Control or Monitoring Manager sets For Delivery | Manager gate cannot be tested; Custodian has an extra right | Test current Custodian path as Built; mark the manager gate Planned | Planned |
| C3 | Requisition cancellation should release unused reservations; no header cancellation exists | Proposal §2; BR-RQ-13; `requisition.delivery.service.ts` | Only RDR line cancellation; `cancelled` header never set; reservations never released. PR cancellation closes the purchasing side only | Approver cancels the remaining balance with a reason; unused reservations are released; related POs remain | BR-RQ-13 and terminal `Cancelled` are unreachable; no release-reservation path | Accepted prototype limit; test RDR cancellation and PR-side closure only | Accepted limit |
| C4 | Reorder PR is drawn and required by the proposal; rules mark it Planned; code has none | `Inventory Reorder Point.svg`; Proposal §3 step 6; BR-IN-44; BR-PU-02 | Alert and coverage only; `createShortagePurchaseRequisitionService` requires `awaiting_stock` | Custodian enters an extra quantity and creates a reorder PR after checking coverage | Reorder branch ends at the alert; no PR can be raised from reorder | Test alert/coverage/no-PR; mark reorder PR Planned | Planned |
| C5 | Supplier Receiving is grouped under Purchasing by the client request but lives in Delivery in the code and PLAN | Client module list; PLAN §4; `src/modules/delivery`; `/delivery/receiving` | Delivery module owns supplier receiving, SDRs, and receiving screens | No functional conflict; placement is organizational | File placement only | Keep SR in `03-purchasing.md` and cite the delivery code path | Not a conflict |
| C6 | Internal Delivery flowchart missing from `docs/Flowcharts/` | Folder has 5 SVGs; proposal §7.6; `docs/ERD/05_INTERNAL_DELIVERY_&_RETURNS.svg` | — | Use proposal §7.6 and the ERD SVG | DL branch inventory cannot cite a file in `docs/Flowcharts/` | Use PDF §7.6; note the missing file in every DL review | Open (documentation) |
| C7 | `docs/ERD.md` does not exist; the file is `docs/ERD/ERD.md` | AGENTS/BUSINESS_RULES links; folder listing | — | Read `docs/ERD/ERD.md` | Path only | Use `docs/ERD/ERD.md` | Resolved (QA) |
| C8 | Proposal requires a reason for urgent requests; no field or rule exists | Proposal §2 step 1; BR-RQ-03; `CreateRequisitionDto` | `isUrgent` boolean only | An urgent request includes a reason for urgency | Urgency reason cannot be validated | Test priority ordering only; log the missing reason | Open |
| C9 | Requisition `Cancelled` status exists but no service sets it | Schema enum, list filters, and badges; no header cancellation service | Only line-level `cancelled_qty`; header stays Delivered/Fulfilled. PR `cancelled` is now reachable and changes no requisition | A cancelled request ends as Cancelled | Requisition header Cancelled is unreachable; PR cancellation is a separate controlled action | Accepted prototype limit; test PR cancellation but not RF cancellation | Accepted limit |
| C10 | Acceptance must decide the whole in-transit quantity; it cannot leave a remainder in transit | Code `acceptDelivery`; BR-DL-04; proposal §5.2 | `accepted + rejected` must equal in-transit for every line | Partial acceptance is allowed; remaining approved quantity can stay open | “Partial acceptance” means accept/reject split, not a deferred remainder | Test the split; treat deferred remainder as not supported | Accepted limit |
| C11 | BR-AC-02 says each role sees only its own screens; admin gets every screen | BR-AC-02; `role-access.service.ts` | `system_administrator` receives the union of all screens | Each role sees only its own screens and actions | Admin menu/access checks conflict | Test admin screen visibility as an accepted limit; assert actions are still role-blocked | Accepted limit |
| C12 | Proposal says Manager maintains item records; code lets Custodian create items too | Proposal §6; `item.actions.ts` | `createItemAction` allows `inventory_custodian` and `inventory_manager` | Inventory Manager maintains item records | Permission expectation differs | Test code behavior; log the proposal conflict | Open |
| C13 | Proposal says Custodian signs the supplier DR; code records receiver and time only | Proposal §5.1 step 3; `supplier_receipts` schema | `received_by` and `received_at`; optional `signed_at` unused | Custodian signs the DR for the accepted quantity | No supplier DR signature record | Test receiver record; mark signature out of scope/pending | Planned |
| C14 | `Delivered` vs `Out for Delivery` wording differs across documents | PLAN §3 decision 11, §7; requisition flowchart; `settleRequisitionAfterDelivery` | `for_delivery` → `out_for_delivery` → `delivered` → `fulfilled` | No single wording; decision 5 refers to a proposed Delivered status | Status expectation is ambiguous | Follow the code status names; state the sequence in each scenario | Accepted limit |
| C15 | Documentation is stale about DB tests, migrations, SDR, and connector D | AGENTS (“no DB-backed tests”); NAVIGATION (corrected 2026-12-01); code | 25 DB-test files; migrations 0000–0006; D flag built; SDR service and screen built | Docs should match the baseline | Baseline notes could mislead testers | Use the code as the baseline; update docs separately | Open (documentation) |
| C16 | Item creation and stock adjustment screens allow roles beyond the proposal’s “Manager maintains item records” | Same as C12; `item.actions.ts`; `adjustment.actions.ts` | Custodian can create items and record counts; Manager approves | Manager maintains item records; Custodian records counts | Role matrix differs | Test the documented role split in BR-AC-02 and log C12 | Open |
| C17 | No supplier-return action or screen, although BR-SR-12 and BR-IN-41 are marked Built | BR-SR-12; BR-IN-41; `stock.service.ts` | `returnToSupplier` exists, called only by tests | Posted stock can go back to the supplier with stock and value reversal | Manual supplier-return path is unreachable | Mark manual path Planned/UI blocked; verify service-level | Open |
| C18 | No SDR screen, although the SDR lifecycle is marked Built | BR-SR-07/08; `supplier-discrepancy.actions.ts`; route list | Fixed 2026-12-01: `/delivery/sdr` lists SDRs; the Custodian records and edits, Purchasing agrees, and either role resolves | Custodian issues SDR; Purchasing agrees; Custodian/Purchasing resolves | Manual SDR lifecycle can now be completed through the UI | Use the screen for QA-SR-06 and QA-SR-07; keep service tests as backend evidence | Resolved |
| C19 | No release-reservation action, although BR-IN-09 is marked Built | BR-IN-09; `stock.service.ts` | `releaseReservation` exists, called only by tests | A reservation can be released once while active | Manual release path is unreachable | Mark manual path Planned/UI blocked; verify service-level | Open |
| C20 | No attachment upload UI, although BR-GN-06 is marked Built | BR-GN-06; `attachment.actions.ts`; components | Service/action exists; no screen calls it | Attachments belong to exactly one record | Manual attachment path is unreachable | Mark Planned/UI blocked; verify service-level | Open |
| C21 | Purchase Requisition `Cancelled` status exists but no action sets it | `purchase_requisition_status` enum; BR-PU-02; BR-PU-14; `purchase-requisition.cancel.service.ts` | Fixed 2026-12-02: Purchasing Staff can cancel an open PR with a reason when no linked PO is pending, for revision, approved, placed, or partially received. Coverage skips cancelled PRs | PR can be Open, Covered, or Cancelled | PR Cancelled is reachable; a dead demand can be closed without changing a PO, requisition, or stock | Test the Open → Covered → reopened → Cancelled path in QA-PU-11 | Resolved |

---

## Detailed notes

### C1 — Stock check timing

The drawn requisition flowchart checks usable stock and available reservations before the manager decision. `BUSINESS_RULES.md` §3 redraws the flow as approval → connector A → Inventory check. The proposal §2 describes the system checking stock at step 3 and the manager reviewing at step 4. The code approves first and reserves later.

QA handling:

- `QA-RQ-01` follows the proposal sequence for the primary expectation.
- `QA-RQ-07` treats the code’s post-approval queue as the current alternate.
- If the team accepts the code order, mark C1 `Accepted limit` and change the primary scenario to the code order.

### C2 — For Delivery gate

The proposal and `Inventory.svg` put the “manager marks ready items For Delivery” step before dispatch. The code sets `for_delivery` inside `prepareAcknowledgementReceiptService`, which the Custodian runs. No manager action exists.

QA handling:

- The Custodian path is `Built (must pass)` for the prototype.
- The Manager gate is `Planned (pending)` and must be stated in the demo guide.

### C3 — Cancellation and reservation release

BR-RQ-13 is marked Planned. The proposal requires cancellation with a reason, release of unused reservations, and retention of accepted/dispatched history. The code only cancels line quantities through an RDR decision. The requisition header never becomes `Cancelled`.

Accepted prototype limit (2026-12-02): manual PR cancellation can close an open purchase request that no longer needs buying, but it does not cancel the requisition, release its reservations, or change a PO. The RF can therefore remain `Awaiting Stock` after its PR is cancelled. Requisition header cancellation remains out of scope.

QA handling:

- Do not mark `QA-RQ-10` as must-pass.
- Test only the RDR cancel path in `QA-DL-08` and PR-side cancellation in `QA-PU-11`.
- Record the missing release-reservation path under C19.

### C4 — Reorder PR

The reorder flowchart ends in “Custodian fills out purchase request”. BR-IN-44 says reorder PRs are planned, and the code only creates shortage PRs from `awaiting_stock`. The proposal §3 step 6 requires a PR when the extra quantity is above zero.

QA handling:

- `QA-IN-22` verifies alert, coverage, and “no PR”.
- `QA-IN-23` records the reorder PR as `Planned (pending)`.
- Do not count the missing PR as a failed check in a Built scenario.

### C5 — Supplier Receiving placement

Keep the checklist grouping as requested: `03-purchasing.md` includes Supplier Receiving. Cite `src/modules/delivery` and `/delivery/receiving` in the scenario metadata. No code move is requested.

### C6 — Missing flowchart

`docs/Flowcharts/` has Requisition, Inventory, Inventory Reorder Point, Purchasing, and Supplier Receiving. The Internal Delivery flow is proposal §7.6 and `docs/ERD/05_INTERNAL_DELIVERY_&_RETURNS.svg`. The QA suite uses proposal §7.6.

### C8 — Urgent reason

The proposal says an urgent request includes the reason. BR-RQ-03 only says urgency moves the request up the queues and never skips a step. The DTO and screen have only a checkbox. QA tests priority ordering, not a reason field.

### C10 — Partial acceptance

`acceptDelivery` requires each line’s `acceptedQty + rejectedQty` to equal the in-transit quantity. A requester cannot accept 2.000 of 4.000 and leave 2.000 in transit; they must reject the 2.000, which creates an RDR. The proposal’s “partial acceptance” language is broader.

QA handling:

- `QA-DL-03` tests a 2.000 accept + 2.000 reject split.
- A deferred remainder is recorded as an accepted prototype limit, not a failing check.

### C11 — Administrator screen scope

`role-access.service.ts` gives `system_administrator` every screen. BR-AC-02 says each role sees only its own screens. The administrator has no account-management screen, so the extra access is not useful for BR-AC-08.

QA handling:

- `QA-RQ-09` records the actual admin menu.
- `QA-DL-10` and action-level checks assert that the admin is still blocked from role-restricted actions.
- Log the screen-scope conflict; do not treat every extra screen as a separate bug.

### C12/C16 — Item creation role

The code allows both Custodian and Manager to create items. The proposal §6 says the Manager maintains item records. BR-AC-02’s action table does not list item creation. Keep the action-level role test aligned with BR-AC-02 and record the extra Custodian right as a conflict.

### C17/C19/C20 — Service-only rules

These are backend rules with no manual path:

- `returnToSupplier` (BR-IN-41, BR-SR-12); the function writes no application audit entry.
- `releaseReservation` (BR-IN-09); the function writes no application audit entry.
- Attachment upload (BR-GN-06).

SDR agree/resolve (BR-SR-07/08) left this list on 2026-12-01: the `/delivery/sdr` screen reaches all four actions.

Verify the remaining rules with existing Vitest service tests where available. Mark manual steps `Planned (pending)` or `UI blocked`; do not claim a manual pass.

---

### C21 — PR Cancelled status

Resolved 2026-12-02. `cancelPurchaseRequisitionService` lets Purchasing Staff cancel an open PR with a reason of at least three characters. It locks the PR header, blocks a PR that is covered or already cancelled, and blocks while any linked PO is `pending_approval`, `for_revision`, `approved`, `placed`, or `partially_received`. Closed and cancelled POs do not block. The change writes `purchase_requisition.cancel` to `audit_log`, notifies the Inventory Custodian with `purchase_requisition_cancelled`, and changes no PO quantity, requisition status, or stock balance.

QA handling:

- `QA-PU-11` tests Open → Covered → reopened → Cancelled.
- The PR cancel action is `Cancel PR` on the Purchasing PR queue; blocked rows show the blocking PO instead.
- C3/C9 remain accepted limits for requisition-header cancellation.

## How to add a conflict

1. Assign the next `C<n>`.
2. Quote the exact source section, file, and line where possible.
3. State the code behavior with the service/action/screen path.
4. State the expected behavior from the proposal.
5. State the QA effect and the scenario IDs affected.
6. Set a status and an owner.
7. Do not close it without a code change, a superseding decision in `PLAN.md`, or an accepted-limit note in the demo guide.

## Open questions that block closure

| Question | Default if unanswered |
|---|---|
| Does the team accept C1 (approve-then-check) as the prototype order? | Keep C1 Open and test the proposal order |
| Will the Manager For Delivery gate be built? | Keep Planned |
| Will the reorder PR be built? | Keep Planned |
| Will the supplier return, release reservation, and attachment screens be built? | Keep UI-blocked/Planned |
| Should the administrator see every screen? | Keep Accepted limit; log only action-level denials |
| Should the Custodian create items? | Test code; keep C12 Open |
