# RCWheels QA scenario checklist

Manual, end-to-end QA for the RCWheels Business Management System prototype. This suite is modular: one file per module, with Access (AC) and Records, audit, notifications (GN) tested inside each module. There is no separate AC or GN module.

**Baseline:** `main` at `b18e8e2` (2026-12-01), plus the Connector G working tree on 2026-12-02. Re-check the baseline line when the commit changes.

**Precedence:** `Proposal_Revised.pdf` wins over `BUSINESS_RULES.md`, the flowcharts, and the code. When code disagrees, the scenario follows the proposal and the deviation is logged in [CONFLICTS.md](CONFLICTS.md). Do not change application code to make a check pass.

**Data:** fictional only. Never use real client records, supplier documents, or personal information.

---

## 1. Files

| File | Covers |
|---|---|
| [01-requisition.md](01-requisition.md) | Requisition (RQ), connectors A/B/D/F, AC and GN checks |
| [02-inventory.md](02-inventory.md) | Inventory (IN), stock events, sales, counts, cost, reorder, AC and GN checks |
| [03-purchasing.md](03-purchasing.md) | Purchasing (PU) and Supplier Receiving (SR), connectors B/D/E/G, AC and GN checks |
| [04-delivery.md](04-delivery.md) | Internal Delivery (DL), connectors C/F, AC and GN checks |
| [TRACEABILITY.md](TRACEABILITY.md) | Every BR-ID, branch, connector, and status |
| [CONFLICTS.md](CONFLICTS.md) | Document, flowchart, proposal, and code conflicts |

---

## 2. Conventions

- **Time zone:** every date and timestamp is observed in **Asia/Manila (UTC+8)**. “Today” means the Manila date when the step runs.
- **Quantities:** handled as whole thousandths. `0.001` is the smallest step; up to 3 decimals. No floating-point arithmetic in expected results.
- **Status values:** `Built (must pass)` and `Planned (pending)`. A rule that exists only in a service, with no screen or action, is recorded as `Built (service-level, UI pending)`.
- **Scenario IDs:** `QA-RQ-01`, `QA-IN-01`, `QA-PU-01`, `QA-SR-01`, `QA-DL-01`.
- **One check per line:** steps and success factors are single `- [ ]` lines.
- **N/A:** a success factor that does not apply is written as `- [ ] SF-xx N/A — reason`. It is never deleted.
- **Evidence:** record the SQL/query result for balances, movements, status history, audit, and notifications. Screenshots are optional unless a defect needs them.
- **Reset:** start a full pass from a disposable database. `npm run db:migrate` then `npm run db:seed`. The seed is idempotent but does not undo stock movements. Never reset the shared hosted project while teammates use it.
- **Seed auth:** the seed needs `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `SEED_USER_PASSWORD` to create sign-in accounts. Without them it writes placeholder auth IDs and nobody can sign in.

---

## 3. Seeded actors

All accounts use the same password: the `SEED_USER_PASSWORD` value at seed time. Emails are fictional `@rcwheels.test` addresses.

| Code | Email | Name | Role | Approver |
|---|---|---|---|---|
| REQ-ROSA | `requester@rcwheels.test` | Rosa Villareal | requester | APPR-MARITES |
| MECH-DANTE | `mechanic1@rcwheels.test` | Dante Abellana | requester (mechanic) | APPR-RAMON |
| MECH-JUN | `mechanic2@rcwheels.test` | Jun Paredes | requester (mechanic) | APPR-RAMON |
| APPR-MARITES | `approver@rcwheels.test` | Marites Lim | requisition approver | — |
| APPR-RAMON | `depthead@rcwheels.test` | Ramon Go | requisition approver | — |
| CUST-LIZA | `custodian@rcwheels.test` | Liza Cabrera | inventory custodian | — |
| MGR-NESTOR | `invmanager@rcwheels.test` | Nestor Uy | inventory manager | — |
| PUR-CARLA | `purchasing@rcwheels.test` | Carla Mendez | purchasing staff | — |
| ACCT-PAOLO | `accounting@rcwheels.test` | Paolo Sy | accounting associate | — |
| OPS-ARNEL | `delivery@rcwheels.test` | Arnel Bacus | delivery operations | — |
| ADMIN-GRACE | `admin@rcwheels.test` | Grace Tan | system administrator | — |

Rosa routes to Marites; both mechanics route to Ramon. This supports the “assigned approver” checks.

---

## 4. Seeded stock baseline

Each item has three balance rows. The seed starts damaged and hold at `0.000`, posts opening usable quantity as one `opening_balance` movement, and leaves average cost at `0.0000` until a receipt.

| Code | Name | Unit | Reorder point | Opening usable | Note |
|---|---|---|---|---|---|
| TIRE-1757013 | Passenger tire 175/70 R13 | pc | 8.000 | 8.000 | Sample request reserves 2.000; available 6.000 |
| TIRE-1956515 | Passenger tire 195/65 R15 | pc | 8.000 | 14.000 | Main stock item |
| RIM-15ALLOY | Alloy rim 15 inch | pc | 4.000 | 6.000 | Partial reservation |
| VALVE-TR413 | Tire valve TR413 | pc | 50.000 | 120.000 | High stock |
| WEIGHT-10G | Wheel balancing weight 10 g | pc | 100.000 | 250.000 | Adjustments |
| LUG-M12 | Lug nut M12 x 1.5 | pc | 40.000 | 96.000 | Sales deductions |

Suppliers: `SUP-001` Sugbo Tire Trading, `SUP-002` Visayas Wheel Supply, `SUP-003` Mactan Auto Parts.

Seed also creates one approved request for TIRE-1757013 × 2.000 with an active reservation. Release or avoid it when a scenario needs the full 8.000 available.

---

## 5. Reusable fixtures

Create a fixture only when the scenario says so. Rebuild it after a reset.

### FIX-PO-10 — placed PO of 10.000

1. CUST-LIZA creates item `ITEM-PO-10` (unit `pc`, reorder point `0.000`).
2. REQ-ROSA submits an RF for `ITEM-PO-10` × 10.000; APPR-MARITES approves.
3. CUST-LIZA marks Awaiting Stock; creates a Purchase Requisition for 10.000.
4. PUR-CARLA creates a PO to SUP-001 for 10.000 at `100.00`; ACCT-PAOLO approves; PUR-CARLA places it.
5. Expected: PO Placed; receiving queue shows 10.000 outstanding.

### FIX-DEAD-PR — open PR with no linked PO

1. CUST-LIZA creates item `ITEM-DEAD-PR` (unit `pc`, reorder point `0.000`).
2. REQ-ROSA submits an RF for `ITEM-DEAD-PR` × 5.000; APPR-MARITES approves.
3. CUST-LIZA marks Awaiting Stock and creates a Purchase Requisition for 5.000.
4. Expected: the PR is Open in `/purchasing/requisitions`, shows committed `0.000` and remaining `5.000`, and offers `Cancel PR`.

### FIX-RF-4 — approved and reserved request

1. REQ-ROSA submits an RF for TIRE-1956515 × 4.000; APPR-MARITES approves.
2. CUST-LIZA reserves 4.000.
3. Expected: RF Approved with 4.000 reserved; AR preparation queue shows it.

### FIX-DISPATCH-4 — dispatched request

1. Complete FIX-RF-4.
2. CUST-LIZA prepares the AR for 4.000, naming `OPS-ARNEL`.
3. CUST-LIZA dispatches.
4. Expected: RF Out for Delivery; 4.000 in transit; AR unsigned.

---

## 6. Success factors used by every scenario

Every scenario includes the applicable factors below. Omitted factors must be shown as N/A with a reason.

| ID | Check |
|---|---|
| SF-01 | **Status:** the record status after each step equals the expected status. |
| SF-02 | **Line quantities:** requested, approved, reserved, dispatched, accepted, returned, cancelled, and outstanding are correct. |
| SF-03 | **Balances:** usable, damaged, and hold are correct; available = usable − active reservations. |
| SF-04 | **In transit:** sent − accepted − returned on the dispatch line. |
| SF-05 | **Value:** inventory value and moving weighted average cost are correct. |
| SF-06 | **History:** status history has who, when, from, to, and reason. |
| SF-07 | **Audit:** an audit entry exists for the event and for every blocked action. |
| SF-08 | **Notification:** the right user or role was notified; no email was sent. |
| SF-09 | **Connector:** only a queue item or flag changed; no stock moved. |
| SF-10 | **Event key:** the event key is unique; a second post is refused. |
| SF-11 | **Negative:** the named record, balance, or status did not change. |
| SF-12 | **Transaction:** a failed event left no partial record, movement, history, audit, or notification. |

---

## 7. Recording results

| Mark | Meaning |
|---|---|
| `[ ]` | Not run |
| `[x]` | Passed |
| `[!]` | Failed; link the defect ID and the violated BR-ID |
| `[-]` | N/A; write the reason |

Severity:

| Level | Meaning |
|---|---|
| S1 | Blocks the demo, loses/corrupts stock or money data, or exposes another user’s data |
| S2 | A business rule or main workflow is broken; a workaround exists |
| S3 | Wording, layout, or minor usability |

A full pass is complete only when every `Built (must pass)` scenario passes. `Planned (pending)` scenarios are recorded but do not gate sign-off.

---

## 8. Known limits at this baseline

These are documented in [CONFLICTS.md](CONFLICTS.md) and [TRACEABILITY.md](TRACEABILITY.md). Do not report them as new defects.

- No manager “For Delivery” action; the Custodian sets For Delivery while preparing the AR.
- No standalone approver cancellation of a request balance; the header `Cancelled` status is unreachable.
- No reorder Purchase Requisition.
- Purchase Requisition `Cancelled` status has no action; a PR can only be Open or Covered.
- No supplier create/update/evaluate screen.
- No supplier-return screen or action; `returnToSupplier` is service-only.
- No release-reservation action; `releaseReservation` is service-only.
- No request timeline screen; placeholder only.
- No system-administrator account-management screen.
- No attachment upload screen; service/action only.
- Seed writes balances and the sample reservation directly, bypassing `stock.service.ts`.
- The administrator role map grants every screen, which conflicts with BR-AC-02.

---

## 9. Quick preflight

- [ ] The app starts and `/login` loads over the expected environment.
- [ ] `/api/health` returns `{"ok":true}`.
- [ ] Every seeded account can sign in.
- [ ] Every role sees its own menu (record the menu once per role).
- [ ] The database has 29 tables and RLS is enabled on all 29.
- [ ] `DATABASE_URL` points at the intended environment; no real client data is present.
- [ ] The Manila date, browser locale, and test clock are understood.
- [ ] A disposable reset method exists before scenarios that need exact balances.
