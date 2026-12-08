# RCWheels Test Scenario Suite

Test scenarios that exercise every process path in the RCWheels Business Management System, each with success-factor checks that prove the business rules hold.

- **Sources:** `BUSINESS_RULES.md` (rule IDs and status), the Mermaid flowcharts in its sections 3–7 (the readable transcription of `docs/Flowcharts/*.svg`, whose labels are vector glyphs), `PLAN.md`, `ERD.md`, `Proposal_Revised.pdf`, and `src/db/seed.ts` (the baseline data).
- **Tie-breaker:** where a rule disagrees with `Proposal_Revised.pdf`, the proposal wins.
- **Scope:** no application code is changed. The baseline is the app's seed; all data is fictional.
- **Sections:** 1) master seed, 2) path inventory, 3) scenarios by area, 4) traceability matrix, 5) branch coverage table, 6) ambiguities and conflicts.

### Conventions

- **Time:** every timestamp is `Asia/Manila` (UTC+8). Reference "now" for scenarios is `2026-11-30`.
- **Quantities:** handled as whole thousandths (integers × `0.001`), up to 3 decimal places, no floating-point arithmetic. `4.000` = `4000` thousandths.
- **Stock model:** each item has one balance row per condition — `usable`, `damaged`, `hold`. **Available = usable − active reservations.** In transit = sent − accepted − returned (derived from dispatch lines). Neither reserved nor in-transit is stored on the balance.
- **Rule status:** `Built` (must pass now) or `Planned` (written but **pending**; the rule is not enforced yet).
- **One check per line** in every success-factor list. Steps and success factors are tickable task-list checkboxes (`- [ ]`).
- **Deltas:** a precondition is a delta from §1. Reach a different balance before step 1 with an approved adjustment (Custodian records, Manager approves) or a supplier receipt.

---

## 1. Master seed data

Baseline: `src/db/seed.ts` (`npm run db:seed`). Fictional only. Each scenario states only its deltas from this master seed.

### 1.1 Roles

The seed inserts all eight roles.

| Role | Abbreviation |
| --- | --- |
| requester | REQ |
| requisition approver | APPR |
| Inventory Custodian | CUST |
| Inventory Control or Monitoring Manager | MGR |
| Purchasing Staff | PURCH |
| Accounting Associate | ACCT |
| Delivery or Operations personnel | OPS |
| system administrator | ADMIN |

### 1.2 Actors

Every account signs in with the email below and the `SEED_USER_PASSWORD` value used when the seed ran. Re-running `npm run db:seed` resets every seeded password to the current value.

| Code | Email | Name | Role | Assigned approver |
| --- | --- | --- | --- | --- |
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

Rosa routes to Marites Lim; the two mechanics route to Ramon Go. This is the two-approver setup used by SC-AC-04.

### 1.3 Items

Each item has one balance row per condition (`usable`, `damaged`, `hold`). The seed starts `damaged` and `hold` at zero, posts the opening usable quantity as one `opening_balance` movement, and leaves the average cost at `0.0000`; a supplier receipt sets the moving weighted average.

| Code | Name | Unit | Reorder point | Opening usable | Notes |
| --- | --- | --- | --- | --- | --- |
| TIRE-1757013 | Passenger tire 175/70 R13 | pc | 8.000 | 8.000 | 2.000 reserved by the seeded sample; available 6.000 |
| TIRE-1956515 | Passenger tire 195/65 R15 | pc | 8.000 | 14.000 | Main item for stock-state scenarios |
| RIM-15ALLOY | Alloy rim 15 inch | pc | 4.000 | 6.000 | Partial reservation / partial approval |
| VALVE-TR413 | Tire valve TR413 | pc | 50.000 | 120.000 | High stock; repeated tests |
| WEIGHT-10G | Wheel balancing weight 10 g | pc | 100.000 | 250.000 | Adjustments |
| LUG-M12 | Lug nut M12 x 1.5 | pc | 40.000 | 96.000 | Sales deductions |

`TIRE-1757013` is already at or below its reorder point at baseline (available 6.000 ≤ point 8.000), so a low-stock alert can be demonstrated without setup.

### 1.4 Suppliers

| Code | Name | Contact |
| --- | --- | --- |
| SUP-001 | Sugbo Tire Trading | Elena Ramos |
| SUP-002 | Visayas Wheel Supply | Victor Chiu |
| SUP-003 | Mactan Auto Parts | Irene Dela Cruz |

### 1.5 Record statuses (reference)

| Record | Statuses |
| --- | --- |
| Requisition | Pending Approval, Rejected, Approved, Awaiting Stock, For Delivery, Out for Delivery, Delivered, Pending Resolution, Fulfilled, Cancelled |
| Purchase Requisition (PR) | Open, Covered, Cancelled |
| Purchase Order (PO) | Pending Approval, For Revision, Approved, Placed, Partially Received, Closed, Cancelled |
| Supplier Discrepancy Report (SDR) | Open, Agreed, Resolved |
| Internal Discrepancy (RDR) | Pending Resolution, Replacement Approved, Cancelled |

### 1.6 Global negative assertions (applied to every scenario)

- [x] Credentials are owned by Supabase Auth; the system stores no passwords (`BR-AC-09`).
- [x] Only `inventory/services/stock.service.ts` changes stock balances; no screen, action, or other module writes a balance (`BR-IN-01`).
- [x] The prototype uses fictional data only (`BR-GN-08`).
- [x] No automated emails exist; all notifications are in-system (`BR-GN-05`).

### 1.7 Baseline and reset

- Start a full pass from a fresh database (local PostgreSQL 18 or a disposable Supabase project): `npm run db:migrate`, then `npm run db:seed`.
- The seed needs `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `SEED_USER_PASSWORD` to create sign-in accounts. Without them it writes placeholder auth IDs and nobody can sign in.
- `npm run db:seed` is idempotent: it keeps existing rows and adds nothing twice, but it does not undo test transactions. Re-seeding does not restore spent stock.
- The seed also creates one approved sample request for `TIRE-1757013` × 2.000 with an active reservation. Use it for the reservation and low-stock paths, or release it before a scenario that needs that item free.
- The scenarios below cite deltas from this baseline. Where a precondition gives a balance other than the seeded one, reach it first with an approved adjustment (Custodian records, Manager approves) or a supplier receipt; the step numbers start from the adjusted state.
- `docs/QA_CHECKLIST.md` §1.2–1.3 uses the same accounts and stock baseline. Keep the three tables here and there in sync when the seed changes.

---

## 2. Path inventory

Branch IDs below are cited by the branch coverage table (section 5) and the scenarios.

### 2.1 Decision branches and terminal states

**Requisition (RQ)**
- `RQ-D1` Required fields valid? → no (loop) / yes
- `RQ-D2` Approver decision → reject / approve
- `RQ-D3` Stock check → all available / some available / none-or-short
- `RQ-D4` Requester inspects → all accepted / some rejected / some still outstanding
- `RQ-X` Approver cancels remaining balance → Cancelled
- Terminals: Fulfilled, Cancelled, Rejected (resubmittable). Wait states: Awaiting Stock, Pending Resolution.

**Inventory (IN) — stock events, sales, counts, cost/reorder**
- Stock events (state machine): receipt→usable, reserve, release, dispatch, accept, return→held, hold→usable, hold→damaged, hold→uncertain(stays), sale, sale-reversal, approved adjustment, supplier return.
- `IN-S1` Sale date after today? → yes (blocked) / no
- `IN-S2` Same record + item already posted? → yes (blocked) / no
- `IN-S3` Quantity within available? → no (blocked) / yes
- `IN-S4` Entered after the sale date? → no (Done) / yes (flag incomplete)
- `IN-C1` Count already waiting for this balance? → yes (blocked) / no
- `IN-C2` Manager decides → reject / approve
- `IN-C3` Same person as counter? → yes (blocked) / no
- `IN-C4` New quantity ≥ reserved? → no (blocked) / yes
- `IN-R1` Event changes inventory value? → supplier receipt / return-to-supplier / dispatch-or-sale
- `IN-R2` Available ≤ reorder point? → no (nothing) / yes (alert)
- `IN-R3` Already covered? → yes (no new PR) / no (create reorder PR)

**Purchasing (PU)**
- `PU-D1` Uncovered shortfall above zero? → no (No PR) / yes (create PR)
- `PU-D2` Accounting decision → return (budget no, For Revision) / approve (budget yes)
- `PU-D3` Supplier/item/quantity/price changed after approval? → yes (re-approve) / no (stay placed)

**Supplier Receiving (SR)**
- `SR-D1` Line result → accepted / rejected / excess / short
- `SR-D2` Supplier will deliver later? → yes (re-receive) / no (cancel balance → G)
- `SR-D3` All PO lines fully received or cancelled? → yes (Closed) / no (Partially Received)

**Internal Delivery (DL)**
- `DL-D1` Active reservation + quantity within it? → no (blocked) / yes
- `DL-D2` Requester inspects → accept / reject
- `DL-D3` Return inspection → usable / damaged / uncertain
- `DL-D4` Approver decides → replace (F) / cancel
- `DL-D5` All required accepted or cancelled? → yes (Fulfilled) / no (F)

### 2.2 Connectors

| ID | Handoff | Source branch |
| --- | --- | --- |
| A | approved RF → Inventory queue | RQ `approve` |
| B | PR → Purchasing queue | RQ shortage / IN reorder |
| C | dispatch + AR → Internal Delivery queue | DL `dispatch` |
| D | accepted receipt → recheck waiting requests (flag only, no stock) | SR `accepted` |
| E | placed PO → Supplier Receiving queue | PU `placed` |
| F | remaining/replacement need → Inventory queue | DL `FIN→no`, `DEC→replace` |
| G | cancelled/failed supply → Purchasing demand review | SR `SR-D2→no` |

### 2.3 Approvals

| Approval | Branch | Negative to assert |
| --- | --- | --- |
| A1 — Requisition approver | RQ-D2 | approving an RF authorizes need, **never** spending |
| A2 — Accounting Associate | PU-D2 | a low-stock alert **never** authorizes spending |

---

## 3. Scenarios

### AC — Access and accounts

#### SC-AC-01 — Another role's action is blocked and audited *(req 12)*

- **Area:** AC. **Flowchart:** role-permission matrix (no flowchart). **Proves:** BR-AC-01, BR-AC-02, BR-AC-03, BR-AC-04, BR-AC-09; BR-GN-04.
- **Actors:** Carla Mendez (Purchasing Staff), Liza Cabrera (Inventory Custodian).
- **Preconditions:** none beyond master seed.
- **Steps / expected result:**
  - [x] **1 · Carla** — opens the Inventory issue screen (a Custodian-only screen) → screen refused; not shown.
  - [x] **2 · Carla** — calls the "record stock count" action (Custodian-only) → server rejects with role error.
  - [x] **3 · Liza** — opens the Inventory issue screen → screen loads (correct role).
- **Success-factor checks:**
  - [x] Carla's account has exactly one role (Purchasing Staff) — no shared login.
  - [x] Both blocked actions return a role error; neither writes any record.
  - [x] One audit-log entry per blocked action, written outside the (rolled-back) transaction: actor = Carla, action = `blocked`, reason = role.
  - [x] No `stock_adjustments` row exists from Carla's attempt.
  - [x] Credentials are Supabase-owned; no password field exists on `users`.
- **Rule status:** Built.

#### SC-AC-02 — Cannot self-approve a PO or a stock count

- **Area:** AC. **Flowchart:** Purchasing, Inventory (stock count). **Proves:** BR-AC-06 (Built), BR-PU-12, BR-IN-32.
- **Actors:** Carla Mendez (Purchasing Staff), Liza Cabrera (Inventory Custodian).
- **Preconditions:** a Pending Approval PO prepared by Carla; a pending stock count counted by Liza.
- **Steps / expected result:**
  - [x] **1 · Carla** — approves the PO she prepared → blocked (self-approval); PO stays Pending Approval.
  - [x] **2 · Liza** — approves the count she counted → blocked (self-approval); count stays pending.
- **Success-factor checks:**
  - [x] Both blocked actions are audited (`blocked`, reason = self-approval).
  - [x] PO remains Pending Approval; the count remains pending; stock unchanged.
  - [x] No revision row and no adjustment/movement row is written.
- **Rule status:** Built (PO and stock counts).

#### SC-AC-03 — Cannot self-approve own requisition

- **Area:** AC. **Flowchart:** Requisition. **Proves:** BR-AC-06 (Planned part).
- **Actors:** Rosa Villareal (requester) acting as her own approver.
- **Preconditions:** Rosa's own RF, Pending Approval; (hypothetically) Rosa holds approver authority on it.
- **Steps / expected result:**
  - [x] **1 · Rosa** — approves her own RF → blocked; RF stays Pending Approval; the block is audited.
- **Success-factor checks:**
  - [x] One audit entry (`blocked`, self-approval); no Approved status; no history `Pending Approval → Approved` row.
- **Rule status:** Planned.

#### SC-AC-04 — Requests route to the assigned approver

- **Area:** AC. **Flowchart:** Requisition. **Proves:** BR-AC-07, BR-RQ-04.
- **Actors:** Rosa Villareal (requester), Dante Abellana (requester), Jun Paredes (requester), Marites Lim (approver), Ramon Go (approver).
- **Preconditions:** Rosa's assigned approver = Marites; Dante's and Jun's assigned approver = Ramon.
- **Steps / expected result:**
  - [x] **1 · Rosa** — submits an RF → Pending Approval in Marites's queue only, not Ramon's.
  - [x] **2 · Dante** — submits an RF → Pending Approval in Ramon's queue only, not Marites's.
  - [x] **3 · Jun** — submits an RF → also lands in Ramon's queue, not Marites's.
- **Success-factor checks:**
  - [!] Each RF carries the requester's assigned approver link; notifications reach only that approver. ```NO APPROVER FILED SHOWN IN THE RF DETAILS PAGE```
  - [x] Rosa's request never appears in Ramon's queue; Dante's and Jun's never appear in Marites's.
- **Rule status:** Planned.

#### SC-AC-05 — Account administration: only the system administrator

- **Area:** AC. **Flowchart:** role-permission matrix. **Proves:** BR-AC-08.
- **Actors:** Grace Tan (system administrator), Liza Cabrera (Custodian).
- **Preconditions:** a mechanic account Jun Paredes.
- **Steps / expected result:**
  - [ ] **1 · Liza** — creates a user account → blocked (not admin).
  - [ ] **2 · Grace** — deactivates Jun → Jun is `is_active = false`; history preserved.
  - [ ] **3 · Jun** — tries to sign in → refused (deactivated).
- **Success-factor checks:**
  - [ ] Liza's attempt is audited; Jun's existing records remain; no record is deleted.
- **Rule status:** Planned.

### RQ — Requisition

#### SC-RQ-01 — In-stock happy path to Fulfilled *(req 1)*

- **Area:** RQ (+ IN, DL). **Flowchart:** Requisition, Inventory, Internal Delivery. **Proves:** BR-RQ-01, BR-RQ-04, BR-RQ-05, BR-RQ-10 (Fulfilled), BR-RQ-11, BR-RQ-15, BR-AC-05, BR-IN-04, BR-IN-07, BR-DL-03, BR-DL-05, BR-DL-12, BR-GN-01, BR-GN-03, BR-GN-05.
- **Actors:** Rosa Villareal (requester), Marites Lim (approver), Liza Cabrera (Custodian), Nestor Uy (Manager), Arnel Bacus (Ops).
- **Preconditions:** TIRE-1956515 usable = 14.000 (seeded opening), damaged = 0, hold = 0; no active reservations. Rosa's approver = Marites.
- **Steps / expected result:**
  - [x] **1 · Rosa** — submits RF: TIRE-1956515 × 4.000, purpose "wheel repair", non-urgent → RF Pending Approval; line requested = 4.000, approved = 0. History: `→ Pending Approval` (Rosa).
  - [x] **2 · Marites** — approves 4.000 → RF Approved; line approved = 4.000. History `Pending Approval → Approved` (Marites). Connector A: RF appears in Inventory queue. Usable unchanged (14.000); nothing reserved.
  - [x] **3 · Liza** — verifies stock, reserves 4.000 → reservation active 4.000; usable 14.000, available 10.000.
  - [x] **4 · Nestor** — sets For Delivery → RF For Delivery.
  - [x] **5 · Liza** — prepares dispatch 4.000 + AR (delivery person = Arnel) → dispatch posted: usable 10.000, reserved 0 (consumed), in-transit 4.000. Connector C: dispatch + AR in Internal Delivery queue.
  - [x] **6 · Arnel** — delivers → Rosa inspects.
  - [x] **7 · Rosa** — accepts 4.000 and signs the AR → accepted 4.000, in-transit 0; usable unchanged 10.000. AR `signed_by = Rosa` + timestamp.
  - [x] **8 · Marites** — marks Fulfilled → RF Fulfilled.
- **Success-factor checks:**
  - [x] RF statuses per step: Pending Approval → Approved → For Delivery → Out for Delivery → Fulfilled.
  - [x] Line quantities end: requested 4.000, approved 4.000, reserved 0 (consumed), dispatched 4.000, accepted 4.000, cancelled 0, outstanding 0.
  - [x] Stock: usable 10.000; damaged 0; hold 0; available 10.000; stock deducted exactly once, at dispatch (not at acceptance).
  - [x] Status history rows for every transition, each with who, when, from, to.
  - [x] Audit-log entry for every event (submit, approve, reserve, dispatch, accept, fulfil).
  - [x] Notifications to the correct actor per event; no email.
  - [x] Connector A created no stock movement; connector D never fired here.
  - [x] The AR records Rosa's identity + timestamp; no drawn signature.
- **Rule status:** Built.

#### SC-RQ-02 — Partial approval (approve less than requested)

- **Area:** RQ. **Flowchart:** Requisition. **Proves:** BR-RQ-05, BR-RQ-08.
- **Actors:** Rosa Villareal, Marites Lim.
- **Preconditions:** RF submitted for RIM-15ALLOY × 10.000. Approval does not check stock, so requesting more than the 6.000 on hand is allowed.
- **Steps / expected result:**
  - [x] **1 · Marites** — approves 6.000 of the 10.000 → RF Approved; line requested = 10.000, approved = 6.000 (stored separately); the 4.000 difference is not approved.
- **Success-factor checks:**
  - [x] Requested and approved are stored on separate columns; only approved 6.000 proceeds to the Inventory queue; history records the partial approval.
- **Rule status:** Built.

#### SC-RQ-03 — Rejected requisition corrected and resubmitted *(req 11)*

- **Area:** RQ. **Flowchart:** Requisition. **Proves:** BR-RQ-06, BR-RQ-15.
- **Actors:** Rosa Villareal, Marites Lim.
- **Preconditions:** RF for VALVE-TR413 × 3.000.
- **Steps / expected result:**
  - [x] **1 · Marites** — rejects with reason "insufficient budget" → RF Rejected; history `Pending Approval → Rejected` (Marites, reason).
  - [x] **2 · Rosa** — corrects quantity to 2.000 and resubmits → RF Pending Approval again.
  - [x] **3 · Marites** — approves 2.000 → RF Approved.
- **Success-factor checks:**
  - [x] The earlier Rejected decision stays in history (append-only); approval runs again; final history shows Pending Approval → Rejected → Pending Approval → Approved.
- **Rule status:** Built.

#### SC-RQ-04 — Urgent request is prioritised, never skips a step

- **Area:** RQ. **Flowchart:** Requisition. **Proves:** BR-RQ-03.
- **Actors:** Rosa Villareal, Marites Lim, Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 14.000 (seeded opening).
- **Steps / expected result:**
  - [x] **1 · Rosa** — submits an RF marked urgent (reason given) → RF Pending Approval, flagged urgent, moved to the front of the queues; approval, stock check, and all later steps still run unchanged.
- **Success-factor checks:**
  - [x] Urgent flag stored; order in the approver/stock queue is ahead of non-urgent; no step is skipped.
- **Rule status:** Built.

#### SC-RQ-05 — Submit on behalf of a mechanic

- **Area:** RQ. **Flowchart:** Requisition. **Proves:** BR-RQ-01, BR-AC-05.
- **Actors:** Rosa Villareal (submitter), Jun Paredes (mechanic/requester).
- **Preconditions:** Jun has his own account.
- **Steps / expected result:**
  - [x] **1 · Rosa** — submits an RF on behalf of Jun → RF keeps both the submitter (Rosa) and the requester (Jun).
- **Success-factor checks:**
  - [x] `submitted_by = Rosa` and requester = Jun are both stored; the AR for this RF is later signed by Jun's own account.
- **Rule status:** Built.

#### SC-RQ-06 — Required-field and quantity validation

- **Area:** RQ. **Flowchart:** Requisition (`RQ-D1`). **Proves:** BR-RQ-02, BR-IN-03.
- **Actors:** Rosa Villareal.
- **Preconditions:** none.
- **Steps / expected result:**
  - [x] **1 · Rosa** — submits (a) an RF with no lines, (b) a line with quantity 0, (c) a line with quantity 0.0001 (4 dp), (d) a line with no purpose → each is rejected at the form, returned with the error highlighted; nothing is saved.
  - [x] **2 · Rosa** — submits a 3-decimal quantity (e.g. 0.125) → accepted.
- **Success-factor checks:**
  - [x] No RF or line row persists; 3-decimal quantities are the maximum precision.
- **Rule status:** Built.

#### SC-RQ-07 — Approver cancels a remaining balance (does not cancel the PO)

- **Area:** RQ. **Flowchart:** Requisition (`RQ-X`). **Proves:** BR-RQ-13, BR-PU-11.
- **Actors:** Marites Lim, plus a linked open PO.
- **Preconditions:** RF approved for 8.000; 5.000 accepted; a PO still open for the remaining 3.000.
- **Steps / expected result:**
  - [ ] **1 · Marites** — cancels the remaining 3.000 with a reason → 3.000 marked cancelled; the PO is **not** cancelled and remains open.
- **Success-factor checks:**
  - [ ] Cancelled quantity = 3.000 stored separately; PO status unchanged; unused reservations released; history + audit entries recorded; RF can become Fulfilled (accepted + cancelled covers approved).
- **Rule status:** Accepted prototype limit (not built). A dead PR can be closed under SC-PU-08 without cancelling the RF.

#### SC-RQ-08 — Line-quantity tracking, unissued need, connector A

- **Area:** RQ. **Flowchart:** Requisition, Inventory. **Proves:** BR-RQ-07, BR-RQ-08, BR-RQ-09.
- **Actors:** Rosa Villareal, Marites Lim, Liza Cabrera.
- **Preconditions:** RF approved for 10.000 of RIM-15ALLOY; usable = 6.000 (seeded opening).
- **Steps / expected result:**
  - [x] **1 · Marites** — approves 10.000 → connector A: RF appears in the Inventory queue; before the Custodian acts, nothing is reserved.
  - [x] **2 · Liza** — (later) reserves the available 6.000 → reserved 6.000 only.
- **Success-factor checks:**
  - [x] Connector A creates a queue entry only (no stock change); reserved stays 0 until Liza reserves; the line tracks requested/approved/reserved/dispatched/accepted/returned/cancelled/outstanding independently; unissued need = approved − accepted − in-transit is computed, not stored.
- **Rule status:** Planned.

#### SC-RQ-09 — Fulfilled only when all accepted/cancelled; receipt alone never fulfils

- **Area:** RQ. **Flowchart:** Requisition. **Proves:** BR-RQ-10, BR-RQ-11, BR-RQ-12.
- **Actors:** Marites Lim; a supplier receipt arrives for the same item.
- **Preconditions:** RF approved for 5.000; a supplier receipt posts 5.000 of the item to stock.
- **Steps / expected result:**
  - [x] **1 · Liza** — records the supplier receipt of 5.000 → RF stays open (not Fulfilled).
  - [x] **2 · Marites** — marks Fulfilled only after the 5.000 is accepted (or separately cancelled) → RF Fulfilled.
- **Success-factor checks:**
  - [x] Receipt never sets Fulfilled; Fulfilled is reachable only when approved = accepted + cancelled; For Delivery is set by the Manager (Planned part).
- **Rule status:** Built (Fulfilled) / Planned (For Delivery by Manager; receipt-never-fulfils).

### IN — Inventory and stock

#### SC-IN-01 — A stock event posts exactly once (`event_key`)

- **Area:** IN. **Flowchart:** Inventory (stock events). **Proves:** BR-IN-02.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 5.000.
- **Steps / expected result:**
  - [x] **1 · Liza** — posts a supplier receipt of 2.000 with event_key `RCPT-0001` → usable 7.000.
  - [x] **2 · Liza** — retries the same event with the same `RCPT-0001` → refused as already posted.
- **Success-factor checks:**
  - [x] One `stock_movements` row only; second attempt refused (no second row, no balance change); the refusal is audited.
- **Rule status:** Built.

#### SC-IN-02 — Stock deducted once, at dispatch; acceptance deducts nothing

- **Area:** IN. **Flowchart:** Inventory (stock events). **Proves:** BR-IN-04, BR-DL-06.
- **Actors:** Liza Cabrera, Rosa Villareal.
- **Preconditions:** TIRE-1956515 usable = 6.000; reservation 3.000 for Rosa's line.
- **Steps / expected result:**
  - [x] **1 · Liza** — dispatches 3.000 → usable 3.000, reserved 0, in-transit 3.000.
  - [x] **2 · Rosa** — accepts 3.000 → usable stays 3.000, in-transit 0.
- **Success-factor checks:**
  - [x] Exactly one negative movement (dispatch); acceptance writes no stock movement.
- **Rule status:** Built.

#### SC-IN-03 — Reservation cannot exceed available (incl. reservation == usable)

- **Area:** IN. **Flowchart:** Inventory. **Proves:** BR-IN-06.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 4.000, no reservations (available 4.000).
- **Steps / expected result:**
  - [x] **1 · Liza** — reserves 4.000 → allowed (available becomes 0).
  - [x] **2 · Liza** — reserves 0.001 more → blocked.
- **Success-factor checks:**
  - [x] Reservation == usable is permitted exactly; any amount beyond available is refused; refusal audited.
- **Rule status:** Built.

#### SC-IN-04 — Reserved stock cannot go to another request or a sale

- **Area:** IN. **Flowchart:** Inventory, Internal Delivery. **Proves:** BR-IN-07, BR-IN-22, BR-DL-01.
- **Actors:** Liza Cabrera, Dante Abellana (second requester).
- **Preconditions:** TIRE-1956515 usable = 4.000; Rosa's line has an active reservation of 4.000 (available 0).
- **Steps / expected result:**
  - [x] **1 · Liza** — dispatches Rosa's reserved 4.000 to Dante's request → blocked.
  - [x] **2 · Liza** — posts a sales deduction of 4.000 for a sale record → blocked (reserved stock cannot be sold).
- **Success-factor checks:**
  - [x] Both blocked and audited; Rosa's reservation remains intact; no dispatch line and no sales movement created.
- **Rule status:** Built.

#### SC-IN-05 — Dispatch ≤ reserved and ≤ usable; remainder stays reserved

- **Area:** IN. **Flowchart:** Inventory, Internal Delivery. **Proves:** BR-IN-08, BR-DL-01.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 10.000; reservation 4.000 for Rosa's line.
- **Steps / expected result:**
  - [x] **1 · Liza** — dispatches 3.000 of the 4.000 reservation → usable 7.000, reserved 1.000 (remainder stays reserved), in-transit 3.000.
  - [x] **2 · Liza** — tries to dispatch 5.000 against the same line → blocked (> reserved and > remaining usable).
- **Success-factor checks:**
  - [x] Partial dispatch leaves the unused reservation active; dispatch == reserved is allowed exactly.
- **Rule status:** Built.

#### SC-IN-06 — A reservation is released once, and only while active

- **Area:** IN. **Flowchart:** Inventory. **Proves:** BR-IN-09.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 5.000; reservation 3.000 active.
- **Steps / expected result:**
  - [x] **1 · Liza** — releases the 3.000 reservation → reserved 0, usable unchanged 5.000.
  - [x] **2 · Liza** — releases it again → refused (already released).
  - [x] **3 · Liza** — attempts to release a consumed reservation (after a dispatch) → refused.
- **Success-factor checks:**
  - [x] Release is single-use and active-only; each refusal audited.
- **Rule status:** Built.

#### SC-IN-07 — Two users reserve the last unit *(req 8)*

- **Area:** IN. **Flowchart:** Inventory. **Proves:** BR-IN-06, BR-IN-10.
- **Actors:** Liza Cabrera (reserving for Rosa), a second Custodian session (reserving for Dante).
- **Preconditions:** TIRE-1956515 usable = 1.000, no reservations (available 1.000).
- **Steps / expected result:**
  - [ ] **1 · Liza + second session** — both reserve the last 1.000 concurrently → exactly one succeeds (available 0); the other sees the reduced availability and is refused.
- **Success-factor checks:**
  - [ ] The `stock_balances` row is locked during reserve (item-ID ordered lock when multiple items); no double claim; no deadlock; one audit row per attempt.
- **Rule status:** Built.

#### SC-IN-08 — An incomplete balance blocks reservation until verified

- **Area:** IN. **Flowchart:** Inventory (sales, counts). **Proves:** BR-IN-11.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 5.000, `is_incomplete = true`.
- **Steps / expected result:**
  - [x] **1 · Liza** — reserves 2.000 → blocked (balance flagged incomplete).
  - [x] **2 · Liza** — records a physical count and it is approved → flag clears.
  - [x] **3 · Liza** — reserves 2.000 → succeeds.
- **Success-factor checks:**
  - [x] Reservation refused while incomplete; audited; after clear, reservation proceeds.
- **Rule status:** Built.

#### SC-IN-09 — Return goes to Held, then inspected usable/damaged/uncertain *(req 3)*

- **Area:** IN. **Flowchart:** Internal Delivery, Inventory. **Proves:** BR-IN-12, BR-DL-08, BR-DL-09.
- **Actors:** Rosa Villareal, Arnel Bacus, Liza Cabrera.
- **Preconditions:** TIRE-1956515 in-transit 2.000 on Rosa's line.
- **Steps / expected result:**
  - [x] **1 · Rosa** — issues an RDR for 2.000 → Pending Resolution; return posted: in-transit 0, hold 2.000.
  - [x] **2 · Liza** — inspects the return → 1.000 usable, 1.000 damaged → usable +1.000, hold 0, damaged +1.000.
  - [x] **3 · Liza** — re-inspects an uncertain return → stays held until judged.
- **Success-factor checks:**
  - [x] Each return posts once; hold is the intermediate state; uncertain stays held (no premature usable/damaged).
- **Rule status:** Built.

#### SC-IN-10 — Rejected supplier goods never enter the balances

- **Area:** IN. **Flowchart:** Supplier Receiving, Inventory. **Proves:** BR-IN-13, BR-SR-05.
- **Actors:** Liza Cabrera.
- **Preconditions:** PO line for TIRE-1956515, balance 3.000.
- **Steps / expected result:**
  - [x] **1 · Liza** — inspects a delivery of 3.000 and rejects all → accepted 0, rejected 3.000; no usable movement; the 3.000 stays on the receipt line.
- **Success-factor checks:**
  - [x] No `stock_movements` row; usable unchanged; rejected quantity retained on the receipt line.
- **Rule status:** Built.

#### SC-IN-11 — Corrections are linked reversals/adjustments, append-only

- **Area:** IN. **Flowchart:** Inventory. **Proves:** BR-IN-14, BR-GN-02.
- **Actors:** Liza Cabrera.
- **Preconditions:** a sales deduction of 2.000 was posted earlier (wrong entry).
- **Steps / expected result:**
  - [ ] **1 · Liza** — records a linked reversal → a new movement `+2.000` referencing the original (`reverses_movement_id`); the original row is never edited or deleted.
- **Success-factor checks:**
  - [ ] Original row intact; reversal links to it; history append-only.
- **Rule status:** Built.

#### SC-IN-12 — Sales deduction: only Custodian, no future date, no duplicate *(req 10)*

- **Area:** IN. **Flowchart:** Inventory (sales). **Proves:** BR-IN-20, BR-IN-21, BR-IN-23.
- **Actors:** Carla Mendez (wrong role), Liza Cabrera (Custodian).
- **Preconditions:** TIRE-1956515 usable = 10.000.
- **Steps / expected result:**
  - [ ] **1 · Carla** — posts a sales deduction → blocked (only Custodian).
  - [ ] **2 · Liza** — posts a deduction with sale date `2026-12-05` (future) → blocked.
  - [ ] **3 · Liza** — posts item TIRE-1956515, sales record `S-100`, qty 2.000 → posted, usable 8.000.
  - [ ] **4 · Liza** — posts the same record `S-100` + TIRE-1956515 again → blocked (already posted).
- **Success-factor checks:**
  - [ ] Each blocked action audited; only the Custodian may post or reverse; the source line posts once; no future date accepted.
- **Rule status:** Built.

#### SC-IN-13 — Sale cannot exceed available stock

- **Area:** IN. **Flowchart:** Inventory (sales). **Proves:** BR-IN-22.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 6.000, active reservations 2.000 (available 4.000).
- **Steps / expected result:**
  - [ ] **1 · Liza** — posts a sale of 5.000 → blocked (exceeds available 4.000).
- **Success-factor checks:**
  - [ ] Blocked and audited; usable unchanged; the reserved 2.000 is untouched.
- **Rule status:** Built.

#### SC-IN-14 — Late sales entry posts and flags the balance incomplete *(req 10)*

- **Area:** IN. **Flowchart:** Inventory (sales). **Proves:** BR-IN-24, BR-IN-11.
- **Actors:** Liza Cabrera, Nestor Uy.
- **Preconditions:** TIRE-1956515 usable = 10.000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — posts a sale whose sale date is in the past (entered late) → deduction posts; the balance is flagged incomplete; Manager and Custodians are notified; subsequent reservation is blocked until a count is recorded and approved.
- **Success-factor checks:**
  - [ ] Late entry still posts but flags; incomplete flag set; notifications to Manager + Custodians; reservation blocked until cleared.
- **Rule status:** Built.

#### SC-IN-15 — Sales reversal: linked, once, at original cost, original never edited

- **Area:** IN. **Flowchart:** Inventory (sales). **Proves:** BR-IN-25, BR-GN-02.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 average cost = 120.0000 (the seed starts at 0.0000; accept a receipt at 120.000 first) and a sales deduction of 2.000 posted at that cost.
- **Steps / expected result:**
  - [ ] **1 · Liza** — reverses the deduction → `+2.000` at unit cost 120.0000, linked to the original.
  - [ ] **2 · Liza** — reverses it again → blocked (a deduction can be reversed once).
- **Success-factor checks:**
  - [ ] Stock added back at original cost; reversal is single-use; original row unedited.
- **Rule status:** Built.

#### SC-IN-16 — Stock count: only Custodian records; one pending per balance

- **Area:** IN. **Flowchart:** Inventory (counts). **Proves:** BR-IN-30, BR-IN-31.
- **Actors:** Carla Mendez (wrong role), Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable = 5.000.
- **Steps / expected result:**
  - [ ] **1 · Carla** — records a count → blocked (only Custodian).
  - [ ] **2 · Liza** — records count 4.000 → pending adjustment; recorded system quantity 5.000 captured at count time; Manager notified.
  - [ ] **3 · Liza** — records a second count on the same balance → blocked (one pending at a time).
- **Success-factor checks:**
  - [ ] Recorded quantity snapshot kept; single pending enforced; block audited.
- **Rule status:** Built.

#### SC-IN-17 — Count approved by a different Manager; ≥ reserved; clears the flag

- **Area:** IN. **Flowchart:** Inventory (counts). **Proves:** BR-IN-32, BR-IN-33.
- **Actors:** Liza Cabrera, Nestor Uy.
- **Preconditions:** pending count: recorded 5.000, counted 4.000; balance incomplete.
- **Steps / expected result:**
  - [ ] **1 · Nestor** — approves the count → posted: usable moves by −1.000 (counted − recorded); incomplete flag cleared; counter notified.
  - [ ] **2 · Nestor** — approves a second count → blocked (already approved/one pending rule).
- **Success-factor checks:**
  - [ ] Approval by a different person than the counter; adjustment posts once; usable cannot fall below active reservations; flag cleared.
- **Rule status:** Built.

#### SC-IN-18 — Rejected count: reason required, no change, notify the counter

- **Area:** IN. **Flowchart:** Inventory (counts). **Proves:** BR-IN-34.
- **Actors:** Liza Cabrera, Nestor Uy.
- **Preconditions:** pending count on TIRE-1956515.
- **Steps / expected result:**
  - [ ] **1 · Nestor** — rejects with a reason → count Rejected; stock unchanged; Liza (counter) notified.
- **Success-factor checks:**
  - [ ] Reason stored; no movement row; no flag change; notification to the counter.
- **Rule status:** Built.

#### SC-IN-19 — Moving weighted average cost: receipt in, supplier-return out, dispatch/sale at average

- **Area:** IN. **Flowchart:** Inventory (cost/reorder). **Proves:** BR-IN-40.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable 0.000 and average cost 120.0000. Setup from the seed: accept a 10.000 receipt at 120.000, then deduct that 10.000 (sale or approved adjustment) so usable returns to 0.000 while the average cost stays 120.0000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — accepts 10.000 at PO price 130.000 → avg cost recomputed to 130.000.
  - [ ] **2 · Liza** — dispatches 4.000 → movement at 130.000.
  - [ ] **3 · Liza** — returns 2.000 to supplier → receipt cost (130.000) taken back out.
- **Success-factor checks:**
  - [ ] MWAC updated only on accepted receipts; dispatch/sale move at current average; supplier return removes the receipt cost.
- **Rule status:** Built.

#### SC-IN-20 — Supplier return ≤ receipt posted (minus earlier returns) or available

- **Area:** IN. **Flowchart:** Inventory. **Proves:** BR-IN-41, BR-SR-12.
- **Actors:** Liza Cabrera.
- **Preconditions:** a receipt posted 5.000 of TIRE-1956515; usable = 5.000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — returns 3.000 → allowed (usable 2.000, value reversed).
  - [ ] **2 · Liza** — returns 3.000 more → blocked (> receipt posted − returns, and > available).
- **Success-factor checks:**
  - [ ] Cumulative returns cannot exceed what the receipt line posted; no return of never-posted goods (a rejected-before-posting item causes no value reversal).
- **Rule status:** Built.

#### SC-IN-21 — Reorder point maintained by the Manager, audited old/new

- **Area:** IN. **Flowchart:** Inventory (reorder). **Proves:** BR-IN-42.
- **Actors:** Nestor Uy, Liza Cabrera (wrong role).
- **Preconditions:** TIRE-1956515 reorder point = 8.000 (seeded).
- **Steps / expected result:**
  - [ ] **1 · Liza** — tries to change the reorder point → blocked (Manager only).
  - [ ] **2 · Nestor** — changes it to 6.000 → stored; audit entry with old 8.000 → new 6.000.
- **Success-factor checks:**
  - [ ] Only Manager may maintain it; change audited with old and new value.
- **Rule status:** Built.

#### SC-IN-22 — Reorder alert fires on crossing, no repeat until above again *(req 9)*

- **Area:** IN. **Flowchart:** Inventory Reorder Point. **Proves:** BR-IN-43.
- **Actors:** Liza Cabrera, Nestor Uy.
- **Preconditions:** TIRE-1956515 reorder point 8.000; usable 14.000, no reservations (available 14.000).
- **Steps / expected result:**
  - [ ] **1 · Liza** — sales deduction 6.500 → available 7.500 (crosses below 8.000) → alert fires to Custodian + Manager.
  - [ ] **2 · Liza** — further deduction 0.500 → available 7.000, still below → no repeat alert.
  - [ ] **3 · Liza** — accepts a receipt of 2.000 → available 9.000 (above point) → alert resolves.
  - [ ] **4 · Liza** — sales deduction 1.500 → available 7.500 (below 8.000) → alert fires again.
- **Success-factor checks:**
  - [ ] Alert fires exactly when available crosses from above to ≤ point; stays unresolved with no repeat while below; re-arms after rising above and falling again; dispatch (which consumes its own reservation) does not change available.
- **Rule status:** Built.

#### SC-IN-23 — Reorder alert lists coverage and creates no PR *(req 9)*

- **Area:** IN. **Flowchart:** Inventory Reorder Point. **Proves:** BR-IN-44 (alert + coverage).
- **Actors:** Liza Cabrera, Nestor Uy.
- **Preconditions:** TIRE-1757013 available 6.000 (point 8.000; the seeded 2.000 reservation already puts it below the point); an open PO for TIRE-1757013 with outstanding 6.000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — reviews the alert → the alert lists the open PO (outstanding 6.000) and any open PR; since already covered, no new PR is created; the Custodian enters no quantity.
  - [ ] **2 · Liza** — opens the alert, which lands on `/inventory/low-stock` → TIRE-1757013 is listed with available 6.000, point 8.000, and the open PO (6.000 outstanding) as coverage; the reorder PR quantity field starts empty.
  - [ ] **3 · Nestor** — opens `/inventory/low-stock` → sees the same list and coverage, with no reorder PR form.
- **Success-factor checks:**
  - [ ] The alert shows coverage but never authorizes spending and creates no PR; low-stock alert ≠ purchase approval.
- **Rule status:** Built (alert, coverage, and the low-stock review; reorder PR creation is SC-PU-10).

#### SC-IN-24 — Only `stock.service.ts` writes balances

- **Area:** IN. **Flowchart:** (all). **Proves:** BR-IN-01.
- **Actors:** any actor calling a non-stock module.
- **Preconditions:** none.
- **Steps / expected result:**
  - [ ] **1 · any actor** — attempts to write `stock_balances` directly from a screen/action/other module → impossible by construction (all balance writes route through the stock service).
- **Success-factor checks:**
  - [ ] This is asserted as a negative in every scenario; no scenario can produce a balance change outside the stock service.
- **Rule status:** Built.

#### SC-IN-25 — Unique item codes; a new item opens three zero balances

- **Area:** IN. **Flowchart:** Inventory. **Proves:** BR-IN-45.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 already exists.
- **Steps / expected result:**
  - [ ] **1 · Liza** — creates a second item with code `TIRE-1956515` → blocked (duplicate).
  - [ ] **2 · Liza** — creates `BELT-500` → allowed; three balance rows (usable/damaged/hold) open at 0.
- **Success-factor checks:**
  - [ ] Duplicate code refused; new item's three balances are 0.
- **Rule status:** Built.

### PU — Purchasing

#### SC-PU-01 — Shortage PR created only when uncovered shortfall > 0 *(req 4)*

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-01, BR-PU-02 (shortage).
- **Actors:** Liza Cabrera.
- **Preconditions:** RF line approved 10.000; usable 4.000; no in-transit, no reservations, no open PO.
- **Steps / expected result:**
  - [ ] **1 · Liza** — computes uncovered shortfall = 10 − 4 = 6.000 (> 0) → creates a shortage PR (linked to the requisition line) of 6.000, status Open → connector B: PR in Purchasing queue.
- **Success-factor checks:**
  - [ ] PR quantity equals only the uncovered shortfall; PR linked to the requisition line; uncovered = approved − accepted − in-transit − reserved − allocated outstanding PO.
- **Rule status:** Built.

#### SC-PU-02 — A PR never authorizes a purchase; only an approved PO does

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-03, BR-RQ-16.
- **Actors:** Liza Cabrera, Carla Mendez.
- **Preconditions:** an Open shortage PR for 6.000.
- **Steps / expected result:**
  - [ ] **1 · Carla** — tries to place a supplier order directly from the PR → blocked (no PO prepared/approved).
- **Success-factor checks:**
  - [ ] Creating/approving a requisition or PR produces no spending authorization; only an approved PO does.
- **Rule status:** Built.

#### SC-PU-03 — PO preparation requires supplier and a positive quantity and price

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-04 (PO preparation).
- **Actors:** Carla Mendez.
- **Preconditions:** an Open PR.
- **Steps / expected result:**
  - [ ] **1 · Carla** — prepares a PO with no supplier, or a line with quantity 0, or unit price 0 → rejected.
  - [ ] **2 · Carla** — prepares a PO with supplier + line qty 1.000 at price 130.000 → saved Pending Approval.
- **Success-factor checks:**
  - [ ] Invalid POs rejected; valid PO has supplier and positive qty/price.
- **Rule status:** Built.

#### SC-PU-04 — New PO is Pending Approval and goes to Accounting; yes/no with reason

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-05, BR-PU-06.
- **Actors:** Carla Mendez, Paolo Sy.
- **Preconditions:** a prepared PO.
- **Steps / expected result:**
  - [ ] **1 · Carla** — submits the PO → Pending Approval, routed to Accounting.
  - [ ] **2 · Paolo** — approves with budget "yes" and a reason → Approved (version stored).
- **Success-factor checks:**
  - [ ] New PO starts Pending Approval; Accounting records a yes/no with a reason; no budget table is used.
- **Rule status:** Built.

#### SC-PU-05 — Accounting returns a PO → For Revision → revise → resubmit *(req 6)*

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-07, BR-PU-09.
- **Actors:** Paolo Sy, Carla Mendez.
- **Preconditions:** a Pending Approval PO.
- **Steps / expected result:**
  - [ ] **1 · Paolo** — returns it "budget no" with a reason → PO For Revision.
  - [ ] **2 · Carla** — revises and resubmits → PO back to Pending Approval.
  - [ ] **3 · Paolo** — approves → Approved.
- **Success-factor checks:**
  - [ ] Every version and its review are kept (`purchase_order_revisions`); nothing overwritten.
- **Rule status:** Built.

#### SC-PU-06 — Cannot place until the exact version is approved; change → reapproval *(req 6)*

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-08, BR-PU-09.
- **Actors:** Carla Mendez, Paolo Sy.
- **Preconditions:** an Approved PO (version 1).
- **Steps / expected result:**
  - [ ] **1 · Carla** — tries to place the PO before approval → blocked.
  - [ ] **2 · Carla** — changes the price → PO needs reapproval (back to Pending Approval).
  - [ ] **3 · Paolo** — approves version 2 → Placed allowed.
- **Success-factor checks:**
  - [ ] Placement requires approval of that exact version; a supplier/item/qty/price change voids prior approval; earlier commitment kept.
- **Rule status:** Built.

#### SC-PU-07 — Placed PO reaches Supplier Receiving (connector E) and is followed up

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-10, BR-PU-13.
- **Actors:** Carla Mendez, Paolo Sy.
- **Preconditions:** an Approved PO.
- **Steps / expected result:**
  - [ ] **1 · Carla** — places the order → PO Placed; connector E: PO with expected quantities appears in the Supplier Receiving queue; Carla follows up open POs; Paolo can see them.
- **Success-factor checks:**
  - [ ] E handoff carries expected quantities; follow-up and Accounting visibility hold.
- **Rule status:** Built (handoff) / Planned (receiving screen).

#### SC-PU-08 — PO balance cancelled only with Accounting; RF stays open; G review; dead PR *(req 7)*

- **Area:** PU. **Flowchart:** Purchasing, Supplier Receiving. **Proves:** BR-PU-11, BR-PU-14.
- **Actors:** Paolo Sy, Carla Mendez, Liza Cabrera.
- **Preconditions:** a Placed/Partially Received PO with outstanding balance 4.000; the linked requisition still needs the items.
- **Steps / expected result:**
  - [ ] **1 · Carla** — tries to cancel the PO balance → blocked (needs Accounting).
  - [ ] **2 · Paolo** — opens Accounting review and authorizes the balance cancellation with a reason → balance cancelled.
  - [ ] **3 · Carla** — opens the Purchasing notification → PR queue opens with `Review demand`; the reopened PR shows the committed quantity and the 4.000 remaining, plus a **Reopened after cancellation** marker.
  - [ ] **4 · Liza** — checks the RF → still Awaiting Stock; stock unchanged.
  - [ ] **5 · Carla** — cancels the reopened PR with a reason after the need is separately abandoned → PR Cancelled; no PO, RF, or stock change; Liza is notified.
- **Success-factor checks:**
  - [ ] Cancellation authorized by Accounting; the requisition stays open (a cancelled PO does not cancel the RF); G reopens the demand review.
  - [ ] Dead PR cancellation requires a reason and is blocked while a draft or active PO exists.
  - [ ] PR cancellation changes no PO quantity, requisition status, or stock balance.
- **Rule status:** Built.

#### SC-PU-09 — Cannot self-approve a PO

- **Area:** PU. **Flowchart:** Purchasing. **Proves:** BR-PU-12, BR-AC-06.
- **Actors:** Carla Mendez.
- **Preconditions:** a Pending Approval PO prepared by Carla.
- **Steps / expected result:**
  - [ ] **1 · Carla** — approves her own PO → blocked; PO stays Pending Approval.
- **Success-factor checks:**
  - [ ] Block audited; no revision/approval row written.
- **Rule status:** Built.

#### SC-PU-10 — Reorder PR (no requisition line)

- **Area:** PU. **Flowchart:** Purchasing, Inventory Reorder Point. **Proves:** BR-PU-02 (reorder), BR-IN-44 (reorder PR).
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1757013 available ≤ reorder point (seeded: available 6.000, point 8.000) and not covered by any open PO/PR.
- **Steps / expected result:**
  - [ ] **1 · Liza** — checks coverage, enters a quantity, and creates a reorder PR (no requisition line), status Open → connector B.
- **Success-factor checks:**
  - [ ] Reorder PR has no requisition line; it links to the PO lines that later cover it so demand is not counted twice.
  - [ ] A second reorder PR for TIRE-1757013 while the first is open is blocked with a readable message.
- **Rule status:** Built (raised from `/inventory/low-stock`).

### SR — Supplier receiving

#### SC-SR-01 — Receive only against a Placed or Partially Received PO

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-01.
- **Actors:** Liza Cabrera.
- **Preconditions:** a Pending Approval PO and a Placed PO.
- **Steps / expected result:**
  - [ ] **1 · Liza** — records a receipt against the Pending Approval PO → blocked.
  - [ ] **2 · Liza** — records a receipt against the Placed PO → allowed.
- **Success-factor checks:**
  - [ ] Block audited; receipt only linked to a Placed/Partially Received PO.
- **Rule status:** Built (service) / Planned (screen).

#### SC-SR-02 — Receipt records DR number, invoice, receiver, delivered quantity

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-02.
- **Actors:** Liza Cabrera, Arnel Bacus (assisting).
- **Preconditions:** a Placed PO.
- **Steps / expected result:**
  - [ ] **1 · Liza** — records the receipt with DR no, invoice no, receiver, and delivered quantity per line → stored; Ops may assist.
- **Success-factor checks:**
  - [ ] All receipt fields recorded; receiver identity captured.
- **Rule status:** Built (service) / Planned (screen).

#### SC-SR-03 — Inspect: accepted + rejected = delivered; rejected needs a note *(req 5)*

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-03, BR-SR-04.
- **Actors:** Liza Cabrera.
- **Preconditions:** PO line for RIM-15ALLOY ordered 10.000; delivery of 8.000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — inspects → accepted 6.000, rejected 2.000 (note required); partial acceptance allowed; accepted + rejected = 8.000 delivered.
- **Success-factor checks:**
  - [ ] Accepted + rejected equals delivered; rejected requires a note; partial acceptance permitted.
- **Rule status:** Built (service) / Planned (screen).

#### SC-SR-04 — Check against outstanding balance; rejected stays outstanding *(req 5)*

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-04.
- **Actors:** Liza Cabrera.
- **Preconditions:** PO of 10; 6 accepted earlier → outstanding 4 (ordered − cancelled − accepted).
- **Steps / expected result:**
  - [ ] **1 · Liza** — checks the next delivery against the outstanding 4, not the original 10 → a delivery over 4 is treated as excess (see SC-SR-06); rejected quantity stays outstanding.
- **Success-factor checks:**
  - [ ] A PO of 10 with 6 accepted has 4 outstanding.
- **Rule status:** Built.

#### SC-SR-05 — Accepted posts once at PO price; rejected never enters

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-05, BR-IN-13.
- **Actors:** Liza Cabrera.
- **Preconditions:** PO line price 130.000; delivery 8.000, accepted 6.000, rejected 2.000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — records the receipt → accepted 6.000 posts usable +6.000 once at 130.000; rejected 2.000 never enters any balance.
- **Success-factor checks:**
  - [ ] Single posting per receipt line; posting at the PO line price; rejected quantity on the receipt line only.
- **Rule status:** Built (service) / Planned (screen).

#### SC-SR-06 — Excess over the PO balance is held as disputed

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-06.
- **Actors:** Liza Cabrera, Carla Mendez.
- **Preconditions:** PO line outstanding 4.000; supplier delivers 6.000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — records at most 4.000 against the balance; the excess 2.000 is held as disputed (not added to usable) and recorded in an SDR.
  - [ ] **2 · Carla** — records the resolution with the supplier.
- **Success-factor checks:**
  - [ ] Receipt never records more than the balance; excess never enters usable automatically.
- **Rule status:** Built (service) / Planned (screen).

#### SC-SR-07 — SDR lifecycle: Open → Agreed → Resolved; credited not re-reported

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-07.
- **Actors:** Liza Cabrera, Carla Mendez.
- **Preconditions:** a PO line with rejected quantity and a short line.
- **Steps / expected result:**
  - [ ] **1 · Liza** — issues an SDR for the rejected line and one for the short line → SDRs Open.
  - [ ] **2 · Carla** — agrees an action with the supplier → SDR Agreed.
  - [ ] **3 · Liza** — confirms resolution → SDR Resolved.
- **Success-factor checks:**
  - [ ] One SDR per line with rejected quantity; one per short line unless an unresolved SDR exists; credited quantity is not reported short again; status moves only Open → Agreed → Resolved.
- **Rule status:** Built (service) / Planned (screen).

#### SC-SR-08 — Commitment (replace/credit/cancel); replacement resolves oldest-first; cancel → G

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-08, BR-IN-40, BR-IN-41, BR-SR-12.
- **Actors:** Carla Mendez, Paolo Sy.
- **Preconditions:** an Agreed SDR for a short line (affected 4.000).
- **Steps / expected result:**
  - [ ] **1 · Carla** — records a replacement commitment (qty ≤ 4.000, expected date) → stored.
  - [ ] **2 · Carla** — records a cancel commitment → asks Accounting to cancel the remaining PO balance through G.
  - [ ] **3 · Carla** — records a credit commitment → changes no PO quantity and is resolved with a note.
- **Success-factor checks:**
  - [ ] Commitment quantity ≤ affected; replacement resolves oldest-first once enough is accepted; cancel routes through G; credit changes no PO quantity.
- **Rule status:** Built (service) / Planned (screen).

#### SC-SR-09 — PO Partially Received until all lines received/cancelled, then Closed *(req 5)*

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-09.
- **Actors:** Liza Cabrera.
- **Preconditions:** a two-line PO; one line fully received, the other outstanding.
- **Steps / expected result:**
  - [ ] **1 · Liza** — records a partial receipt → PO Partially Received.
  - [ ] **2 · Liza** — receipts/cancels the remaining line → PO Closed.
  - [ ] **3 · Liza** — records a delivery with nothing accepted → status unchanged.
- **Success-factor checks:**
  - [ ] Partially Received until every line is received or cancelled; then Closed; nothing-accepted delivery changes nothing.
- **Rule status:** Built.

#### SC-SR-10 — Accepted receipt notifies Awaiting Stock (connector D); no repost *(req 4)*

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-10, BR-IN-05.
- **Actors:** Liza Cabrera.
- **Preconditions:** an RF in Awaiting Stock for TIRE-1956515; a receipt of TIRE-1956515 is accepted.
- **Steps / expected result:**
  - [ ] **1 · Liza** — accepts the receipt → connector D flags the waiting request for recheck and notifies its Custodian; the request itself is unchanged and stock is not posted a second time.
- **Success-factor checks:**
  - [ ] D creates a flag/notification only; no second stock posting; the RF remains Awaiting Stock until the Custodian rechecks.
- **Rule status:** Built (posting) / Planned (flag).

#### SC-SR-11 — Supporting documents attach to the receipt or SDR

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-11, BR-GN-06.
- **Actors:** Liza Cabrera.
- **Preconditions:** a supplier receipt.
- **Steps / expected result:**
  - [ ] **1 · Liza** — attaches the DR scan, invoice, and photos to the receipt or SDR → each attachment belongs to exactly one record.
- **Success-factor checks:**
  - [ ] Attachment has exactly one target; stored against the correct record.
- **Rule status:** Planned.

#### SC-SR-12 — Supplier return reverses stock and value only if previously posted

- **Area:** SR. **Flowchart:** Supplier Receiving. **Proves:** BR-SR-12, BR-IN-40, BR-IN-41.
- **Actors:** Liza Cabrera.
- **Preconditions:** a receipt posted 5.000 of TIRE-1956515; also 2.000 were rejected before posting.
- **Steps / expected result:**
  - [ ] **1 · Liza** — returns the 5.000 posted → stock and value reversed.
  - [ ] **2 · Liza** — attempts to reverse the 2.000 never-posted rejected goods → no value reversal.
- **Success-factor checks:**
  - [ ] Only previously-posted stock is reversed; rejected-before-posting goods cause no stock-value reversal.
- **Rule status:** Built.

### DL — Internal delivery

#### SC-DL-01 — Dispatch only reserved stock, up to the reserved quantity; partial dispatch *(req 2)*

- **Area:** DL. **Flowchart:** Internal Delivery. **Proves:** BR-DL-01, BR-DL-02.
- **Actors:** Liza Cabrera.
- **Preconditions:** TIRE-1956515 usable 10.000; Rosa's line reserved 4.000.
- **Steps / expected result:**
  - [ ] **1 · Liza** — dispatches 3.000 (partial) with delivery person name and one prepared AR → posted; in-transit 3.000.
  - [ ] **2 · Liza** — tries to dispatch 5.000 (> reserved) → blocked.
- **Success-factor checks:**
  - [ ] Dispatch ≤ reserved; partial allowed; a dispatch has a delivery person name and at most one AR.
- **Rule status:** Built.

#### SC-DL-02 — Dispatch and AR appear in the Internal Delivery queue (connector C)

- **Area:** DL. **Flowchart:** Internal Delivery. **Proves:** BR-DL-03.
- **Actors:** Liza Cabrera.
- **Preconditions:** a posted dispatch + prepared AR.
- **Steps / expected result:**
  - [ ] **1 · Liza** — completes the dispatch → connector C puts the dispatch and its AR in the Internal Delivery queue.
- **Success-factor checks:**
  - [ ] Queue item created; no stock change from the handoff itself.
- **Rule status:** Built.

#### SC-DL-03 — Accept and sign the AR (identity + time, no drawn signature) *(req 1)*

- **Area:** DL. **Flowchart:** Internal Delivery. **Proves:** BR-DL-05, BR-AC-05.
- **Actors:** Jun Paredes (mechanic/requester), Arnel Bacus.
- **Preconditions:** a dispatch + AR for Jun's line; in-transit 2.000.
- **Steps / expected result:**
  - [ ] **1 · Jun** — inspects, accepts, and signs the AR → accepted 2.000; AR `signed_by = Jun` and `signed_at` recorded.
- **Success-factor checks:**
  - [ ] The signed-in requester's identity and timestamp are stored; there is no drawn signature.
- **Rule status:** Built.

#### SC-DL-04 — Partial acceptance *(req 2)*

- **Area:** DL. **Flowchart:** Internal Delivery. **Proves:** BR-DL-04, BR-DL-06.
- **Actors:** Rosa Villareal.
- **Preconditions:** dispatch line in-transit 4.000.
- **Steps / expected result:**
  - [ ] **1 · Rosa** — accepts 3.000 and leaves 1.000 → accepted 3.000, in-transit 1.000.
- **Success-factor checks:**
  - [ ] Accepted ≤ in-transit; each acceptance posts once; remaining 1.000 stays open.
- **Rule status:** Built.

#### SC-DL-05 — Rejection → RDR → Pending Resolution (never Rejected) *(req 3)*

- **Area:** DL. **Flowchart:** Internal Delivery. **Proves:** BR-DL-07, BR-RQ-14.
- **Actors:** Rosa Villareal.
- **Preconditions:** a dispatch line in-transit 2.000.
- **Steps / expected result:**
  - [ ] **1 · Rosa** — rejects 2.000 and issues an RDR with problem + affected quantity → RF Pending Resolution; the approved request is **not** changed to Rejected.
- **Success-factor checks:**
  - [ ] RDR records problem and affected quantity; RF goes to Pending Resolution only.
- **Rule status:** Built.

#### SC-DL-06 — Return goes to Held, ≤ in-transit, posted once; then inspected *(req 3)*

- **Area:** DL. **Flowchart:** Internal Delivery. **Proves:** BR-DL-08, BR-DL-09, BR-IN-12.
- **Actors:** Arnel Bacus, Liza Cabrera.
- **Preconditions:** in-transit 2.000 on a rejected line.
- **Steps / expected result:**
  - [ ] **1 · Arnel** — returns 2.000 → in-transit 0, hold 2.000.
  - [ ] **2 · Liza** — inspects → 1.000 usable, 1.000 damaged → usable +1.000, damaged +1.000, hold 0.
  - [ ] **3 · Liza** — marks 1.000 uncertain → stays held.
- **Success-factor checks:**
  - [ ] Return ≤ in-transit; each return line posts once; held is the intermediate state; uncertain stays held.
- **Rule status:** Built.

#### SC-DL-07 — Approver resolves the RDR (replace via F or cancel); then Fulfilled

- **Area:** DL. **Flowchart:** Internal Delivery. **Proves:** BR-DL-10, BR-DL-11, BR-DL-12, BR-RQ-11, BR-RQ-13.
- **Actors:** Marites Lim.
- **Preconditions:** an RDR (Pending Resolution) for 2.000 on Rosa's line; the rest of the line is accepted.
- **Steps / expected result:**
  - [ ] **1 · Marites** — approves a replacement → connector F returns a new need to the Inventory queue; RF stays open.
  - [ ] **2 · Marites** — (alternative) cancels the 2.000 → quantity cancelled.
  - [ ] **3 · Marites** — marks Fulfilled once all required quantities are accepted or cancelled.
- **Success-factor checks:**
  - [ ] Replacement or cancellation is the only resolution; F returns the need to Inventory; Fulfilled only when accepted + cancelled covers approved.
- **Rule status:** Built.

### GN — Records, audit, and notifications

#### SC-GN-01 — Transaction integrity: a failed event leaves no partial records

- **Area:** GN. **Flowchart:** (all). **Proves:** BR-GN-01.
- **Actors:** Liza Cabrera.
- **Preconditions:** a dispatch attempt that fails mid-way (e.g., a forced error after stock movement).
- **Steps / expected result:**
  - [ ] **1 · Liza** — triggers a dispatch that errors mid-way → the event rolls back completely.
- **Success-factor checks:**
  - [ ] No stock movement, no status history, no audit entry, no notification, no dispatch row after the failure; each business event runs in one transaction.
- **Rule status:** Built.

#### SC-GN-02 — A blocked action's audit entry survives rollback

- **Area:** GN. **Flowchart:** (all). **Proves:** BR-GN-04, BR-AC-04.
- **Actors:** Carla Mendez (blocked action).
- **Steps / expected result:**
  - [ ] **1 · Carla** — performs a role-blocked action → rolled back, but its audit entry persists.
- **Success-factor checks:**
  - [ ] The audit row for the blocked action remains after rollback.
- **Rule status:** Built.

#### SC-GN-03 — History is append-only

- **Area:** GN. **Flowchart:** (all). **Proves:** BR-GN-02.
- **Actors:** Liza Cabrera.
- **Preconditions:** a posted sales deduction to correct.
- **Steps / expected result:**
  - [ ] **1 · Liza** — corrects the deduction → it is a linked reversal (or a new version), never an edit or delete of the original row.
- **Success-factor checks:**
  - [ ] Original row unedited; reversal linked; no record ever deleted.
- **Rule status:** Built.

#### SC-GN-04 — Notifications are in-system to the right recipients; no email

- **Area:** GN. **Flowchart:** (all). **Proves:** BR-GN-05.
- **Actors:** (per event).
- **Preconditions:** none.
- **Steps / expected result:**
  - [ ] **1 · (any)** — for a representative event (approval, receipt, dispatch) → a notification goes to the specific user(s) or role(s) named by the rule; no email is sent.
- **Success-factor checks:**
  - [ ] Recipient list matches the rule; notification is an in-system row only.
- **Rule status:** Built.

#### SC-GN-05 — A document attachment belongs to exactly one record

- **Area:** GN. **Flowchart:** (records). **Proves:** BR-GN-06.
- **Actors:** Liza Cabrera.
- **Preconditions:** a PO, a supplier receipt, an SDR, an AR, and an RDR.
- **Steps / expected result:**
  - [ ] **1 · Liza** — attaches a document to exactly one record → allowed.
  - [ ] **2 · Liza** — attaches with zero or two targets → rejected.
- **Success-factor checks:**
  - [ ] Exactly one target FK set; the CHECK constraint holds.
- **Rule status:** Built.

#### SC-GN-06 — End-to-end timeline of one request

- **Area:** GN. **Flowchart:** (all). **Proves:** BR-GN-07.
- **Actors:** (all roles across the flow).
- **Preconditions:** one requisition that went through the full flow.
- **Steps / expected result:**
  - [ ] **1 · (viewer)** — opens the timeline → it links the request's reservations, dispatches, ARs, discrepancies, returns, PRs, POs, and receipts in one traceable view.
- **Success-factor checks:**
  - [ ] Every linked record for the request is reachable from the timeline.
- **Rule status:** Planned.

---

## 4. Traceability matrix

BR-ID → scenarios. Status shown per rule.

### AC

| BR-ID | Scenarios | Status |
| --- | --- | --- |
| BR-AC-01 | SC-AC-01, SC-AC-05 | Built |
| BR-AC-02 | SC-AC-01 | Built |
| BR-AC-03 | SC-AC-01 | Built |
| BR-AC-04 | SC-AC-01, SC-GN-02 | Built |
| BR-AC-05 | SC-RQ-01, SC-RQ-05, SC-DL-03 | Built |
| BR-AC-06 | SC-AC-02 (Built: PO, count), SC-AC-03 (Planned: requisition), SC-PU-09, SC-IN-17 | Mixed |
| BR-AC-07 | SC-AC-04 | Planned |
| BR-AC-08 | SC-AC-05 | Planned |
| BR-AC-09 | global note §1.6, SC-AC-01 | Built |

### RQ

| BR-ID | Scenarios | Status |
| --- | --- | --- |
| BR-RQ-01 | SC-RQ-01, SC-RQ-05 | Built |
| BR-RQ-02 | SC-RQ-06 | Built |
| BR-RQ-03 | SC-RQ-04 | Built |
| BR-RQ-04 | SC-RQ-01, SC-AC-04 | Built |
| BR-RQ-05 | SC-RQ-01, SC-RQ-02 | Built |
| BR-RQ-06 | SC-RQ-03 | Built |
| BR-RQ-07 | SC-RQ-08 | Planned |
| BR-RQ-08 | SC-RQ-02, SC-RQ-08 | Planned |
| BR-RQ-09 | SC-RQ-08 | Planned |
| BR-RQ-10 | SC-RQ-01 (Fulfilled), SC-RQ-09 (For Delivery) | Mixed |
| BR-RQ-11 | SC-RQ-01, SC-RQ-09, SC-DL-07 | Built |
| BR-RQ-12 | SC-RQ-09 | Planned |
| BR-RQ-13 | SC-RQ-07, SC-DL-07 | Accepted limit (not built) |
| BR-RQ-14 | SC-DL-05 | Built |
| BR-RQ-15 | SC-RQ-01, SC-RQ-03 | Built |
| BR-RQ-16 | SC-PU-02 | Planned |

### IN

| BR-ID | Scenarios | Status |
| --- | --- | --- |
| BR-IN-01 | SC-IN-24, global note §1.6 | Built |
| BR-IN-02 | SC-IN-01 | Built |
| BR-IN-03 | SC-RQ-06, SC-IN-01 | Built |
| BR-IN-04 | SC-IN-02, SC-RQ-01 | Built |
| BR-IN-05 | SC-SR-10, SC-SR-05 | Mixed (posting Built, flag Planned) |
| BR-IN-06 | SC-IN-03, SC-IN-07 | Built |
| BR-IN-07 | SC-IN-04, SC-RQ-01 | Built |
| BR-IN-08 | SC-IN-05 | Built |
| BR-IN-09 | SC-IN-06 | Built |
| BR-IN-10 | SC-IN-07 | Built |
| BR-IN-11 | SC-IN-08, SC-IN-14 | Built |
| BR-IN-12 | SC-IN-09, SC-DL-06 | Built |
| BR-IN-13 | SC-IN-10, SC-SR-05 | Built |
| BR-IN-14 | SC-IN-11 | Built |
| BR-IN-20 | SC-IN-12 | Built |
| BR-IN-21 | SC-IN-12 | Built |
| BR-IN-22 | SC-IN-13, SC-IN-04 | Built |
| BR-IN-23 | SC-IN-12 | Built |
| BR-IN-24 | SC-IN-14 | Built |
| BR-IN-25 | SC-IN-15 | Built |
| BR-IN-30 | SC-IN-16 | Built |
| BR-IN-31 | SC-IN-16 | Built |
| BR-IN-32 | SC-IN-17, SC-AC-02 | Built |
| BR-IN-33 | SC-IN-17 | Built |
| BR-IN-34 | SC-IN-18 | Built |
| BR-IN-40 | SC-IN-19, SC-SR-08, SC-SR-12 | Built |
| BR-IN-41 | SC-IN-20, SC-SR-08, SC-SR-12 | Built |
| BR-IN-42 | SC-IN-21 | Built |
| BR-IN-43 | SC-IN-22 | Built |
| BR-IN-44 | SC-IN-23 (alert+coverage), SC-PU-10 (reorder PR) | Built |
| BR-IN-45 | SC-IN-25 | Built |

### PU

| BR-ID | Scenarios | Status |
| --- | --- | --- |
| BR-PU-01 | SC-PU-01 | Built |
| BR-PU-02 | SC-PU-01 (shortage), SC-PU-10 (reorder) | Built |
| BR-PU-03 | SC-PU-02 | Built |
| BR-PU-04 | SC-PU-03 (PO prep); supplier maintenance Planned | Mixed |
| BR-PU-05 | SC-PU-04 | Built |
| BR-PU-06 | SC-PU-04 | Built |
| BR-PU-07 | SC-PU-05 | Built |
| BR-PU-08 | SC-PU-06 | Built |
| BR-PU-09 | SC-PU-05, SC-PU-06 | Built |
| BR-PU-10 | SC-PU-07 | Mixed (handoff Built, screen Planned) |
| BR-PU-11 | SC-PU-08, SC-RQ-07 | Built |
| BR-PU-12 | SC-PU-09, SC-AC-02 | Built |
| BR-PU-13 | SC-PU-07 | Built |
| BR-PU-14 | SC-PU-08 | Built |

### SR

| BR-ID | Scenarios | Status |
| --- | --- | --- |
| BR-SR-01 | SC-SR-01 | Built (service) / Planned (screen) |
| BR-SR-02 | SC-SR-02 | Built (service) / Planned (screen) |
| BR-SR-03 | SC-SR-03 | Built (service) / Planned (screen) |
| BR-SR-04 | SC-SR-03, SC-SR-04 | Built |
| BR-SR-05 | SC-SR-05, SC-IN-10 | Built (service) / Planned (screen) |
| BR-SR-06 | SC-SR-06 | Built (service) / Planned (screen) |
| BR-SR-07 | SC-SR-07 | Built (service) / Planned (screen) |
| BR-SR-08 | SC-SR-08 | Built (service) / Planned (screen) |
| BR-SR-09 | SC-SR-09 | Built |
| BR-SR-10 | SC-SR-10 | Built |
| BR-SR-11 | SC-SR-11 | Planned |
| BR-SR-12 | SC-SR-12, SC-IN-20 | Built |

### DL

| BR-ID | Scenarios | Status |
| --- | --- | --- |
| BR-DL-01 | SC-DL-01, SC-IN-04, SC-IN-05 | Built |
| BR-DL-02 | SC-DL-01 | Built |
| BR-DL-03 | SC-DL-02 | Built |
| BR-DL-04 | SC-DL-04 | Built |
| BR-DL-05 | SC-DL-03 | Built |
| BR-DL-06 | SC-DL-04, SC-IN-02 | Built |
| BR-DL-07 | SC-DL-05 | Built |
| BR-DL-08 | SC-DL-06 | Built |
| BR-DL-09 | SC-DL-06 | Built |
| BR-DL-10 | SC-DL-07 | Built |
| BR-DL-11 | SC-DL-07 | Built |
| BR-DL-12 | SC-DL-07, SC-RQ-01 | Built |

### GN

| BR-ID | Scenarios | Status |
| --- | --- | --- |
| BR-GN-01 | SC-GN-01 | Built |
| BR-GN-02 | SC-GN-03, SC-IN-11, SC-IN-15 | Built |
| BR-GN-03 | every scenario (audit-log check) | Built |
| BR-GN-04 | SC-GN-02, SC-AC-01 | Built |
| BR-GN-05 | SC-GN-04, global note §1.6 | Built |
| BR-GN-06 | SC-GN-05, SC-SR-11 | Built |
| BR-GN-07 | SC-GN-06 | Planned |
| BR-GN-08 | global note §1.6 | Built |

### Uncovered rules

None. Every BR-ID maps to at least one scenario. Two rules are covered as cross-cutting assertions rather than standalone scenarios, both noted above: `BR-IN-01` (only the stock service writes balances — asserted as a negative in every scenario and SC-IN-24) and `BR-GN-08` (fictional data — a global data constraint). The "Planned" halves of mixed-status rules are written but pending.

---

## 5. Branch coverage table

Every flowchart branch → scenario(s).

| Branch | Outcome | Scenario |
| --- | --- | --- |
| RQ-D1 fields valid | no → loop | SC-RQ-06 |
| RQ-D1 fields valid | yes | SC-RQ-01 |
| RQ-D2 approver | reject | SC-RQ-03 |
| RQ-D2 approver | approve | SC-RQ-01, SC-RQ-02 |
| RQ-D3 stock check | all available | SC-RQ-01 |
| RQ-D3 stock check | some available | SC-RQ-02 (partial), SC-RQ-08 |
| RQ-D3 stock check | none / short | SC-PU-01, SC-RQ-08 |
| RQ-D4 requester inspects | all accepted | SC-RQ-01 |
| RQ-D4 requester inspects | some rejected | SC-DL-05 |
| RQ-D4 requester inspects | some outstanding | SC-DL-04 |
| RQ-X approver cancels remaining | → Cancelled | SC-RQ-07 |
| IN stock event: receipt → usable | — | SC-IN-01, SC-SR-05 |
| IN stock event: reserve / release | — | SC-RQ-01, SC-IN-06 |
| IN stock event: dispatch / accept | — | SC-IN-02, SC-RQ-01 |
| IN stock event: return → held | — | SC-IN-09, SC-DL-06 |
| IN stock event: hold → usable/damaged/uncertain | — | SC-IN-09, SC-DL-06 |
| IN stock event: sale / reversal | — | SC-IN-12, SC-IN-15 |
| IN stock event: adjustment | — | SC-IN-17 |
| IN stock event: supplier return | — | SC-SR-12, SC-IN-20 |
| IN-S1 future sale date | yes → blocked | SC-IN-12 |
| IN-S1 future sale date | no | SC-IN-12 |
| IN-S2 duplicate sale line | yes → blocked | SC-IN-12 |
| IN-S2 duplicate sale line | no | SC-IN-12 |
| IN-S3 within available | no → blocked | SC-IN-13 |
| IN-S3 within available | yes | SC-IN-12 |
| IN-S4 late entry | no → Done | SC-IN-12 |
| IN-S4 late entry | yes → flag | SC-IN-14 |
| IN-C1 count already waiting | yes → blocked | SC-IN-16 |
| IN-C1 count already waiting | no | SC-IN-16 |
| IN-C2 manager decides | reject | SC-IN-18 |
| IN-C2 manager decides | approve | SC-IN-17 |
| IN-C3 same person as counter | yes → blocked | SC-AC-02, SC-IN-17 |
| IN-C3 same person as counter | no | SC-IN-17 |
| IN-C4 new ≥ reserved | no → blocked | SC-IN-17 |
| IN-C4 new ≥ reserved | yes | SC-IN-17 |
| IN-R1 value change | supplier receipt / return / dispatch-or-sale | SC-IN-19 |
| IN-R2 available ≤ reorder | no → nothing | SC-IN-22 |
| IN-R2 available ≤ reorder | yes → alert | SC-IN-22 |
| IN-R3 already covered | yes → no new PR | SC-IN-23 |
| IN-R3 already covered | no → reorder PR | SC-PU-10 |
| PU-D1 shortfall > 0 | no → No PR | SC-PU-01 |
| PU-D1 shortfall > 0 | yes → create PR | SC-PU-01 |
| PU-D2 accounting | return (For Revision) | SC-PU-05 |
| PU-D2 accounting | approve | SC-PU-04 |
| PU-D3 changed after approval | yes → re-approve | SC-PU-06 |
| PU-D3 changed after approval | no → stay placed | SC-PU-07 |
| SR-D1 line result | accepted | SC-SR-03, SC-SR-05 |
| SR-D1 line result | rejected | SC-SR-03, SC-SR-05 |
| SR-D1 line result | excess | SC-SR-06 |
| SR-D1 line result | short | SC-SR-04, SC-SR-07 |
| SR-D2 deliver later | yes → re-receive | SC-SR-08 |
| SR-D2 deliver later | no → cancel → G | SC-SR-08, SC-PU-08 |
| SR-D3 all received/cancelled | yes → Closed | SC-SR-09 |
| SR-D3 all received/cancelled | no → Partially Received | SC-SR-09 |
| DL-D1 active reservation | no → blocked | SC-DL-01, SC-IN-04 |
| DL-D1 active reservation | yes | SC-DL-01 |
| DL-D2 requester inspects | accept | SC-DL-03 |
| DL-D2 requester inspects | reject | SC-DL-05 |
| DL-D3 return inspection | usable / damaged / uncertain | SC-DL-06 |
| DL-D4 approver decides | replace (F) | SC-DL-07 |
| DL-D4 approver decides | cancel | SC-DL-07 |
| DL-D5 all required done | yes → Fulfilled | SC-DL-07, SC-RQ-01 |
| DL-D5 all required done | no → F | SC-DL-04, SC-DL-07 |
| Connector A | — | SC-RQ-01, SC-RQ-08 |
| Connector B | — | SC-PU-01, SC-PU-10 |
| Connector C | — | SC-DL-02 |
| Connector D | — | SC-SR-10 |
| Connector E | — | SC-PU-07 |
| Connector F | — | SC-DL-07 |
| Connector G | — | SC-PU-08, SC-SR-08 |
| Approval A1 (requisition) | — | SC-RQ-01, SC-RQ-02, SC-RQ-03 |
| Approval A2 (PO) | — | SC-PU-04, SC-PU-05, SC-PU-06 |

---

## 6. Ambiguities and conflicts

1. **Missing "Internal Delivery" flowchart file.** `docs/Flowcharts/` holds 5 SVGs (Requisition, Inventory, Inventory Reorder Point, Purchasing, Supplier Receiving) but the proposal §7.6 and `BUSINESS_RULES.md` §7 define a sixth flow, Internal Delivery and Returns. The DL branch inventory here is built from `BUSINESS_RULES.md` §7 + proposal §5.2.
2. **Flowchart labels are vector glyphs, not text.** The SVGs contain no `<text>` elements, so the SVG labels cannot be machine-extracted or diffed against the Mermaid in `BUSINESS_RULES.md`. The Mermaid is treated as canonical for branch inventory.
3. **"Delivered" vs "Out for Delivery".** PLAN §7 statuses list both `For Delivery` and `Delivered`, but the Requisition flowchart uses `For Delivery` → `Out for Delivery` → `Fulfilled`; `Delivered` is never a node. Decision 5 says the approver marks Fulfilled "from the proposed Delivered status".
4. **Decision 11 has no BR-ID and no flowchart branch.** The proposed header-status rule (Out for Delivery while any quantity is in transit; Approved once nothing is in transit and a remainder waits) is "for team review" and is not encoded as a business rule. It is verified only implicitly in SC-DL-01/04.
5. **Reorder PR is drawn but marked Planned.** The Inventory Reorder Point flowchart ends in "create reorder PR", while BR-IN-44 and BR-PU-02 mark reorder PRs Planned. SC-PU-10 is written as pending.
6. **Connector D is split.** Posting is Built; the "flag waiting requests for recheck" half is Planned (BR-IN-05). SC-SR-10 tests the Built half now and marks the flag half pending.
7. **Supplier-return value reversal nuance.** Proposal §5.1 adds: reverse stock **and value** only if that quantity was previously posted; goods rejected before posting cause no value reversal. Encoded as a negative check in SC-SR-12/SC-IN-20.
8. **Available-stock nuance for an existing request.** Proposal §3 step 2 says an existing request's stock check includes its own valid reservation and excludes others' reservations; BR-IN-06 states the simpler "reservation ≤ available". Treated as a nuance, not a new rule.
9. **PR cancellation vs RF cancellation.** BR-PU-14 closes only the purchasing demand. Requisition header cancellation and reservation release remain out of scope (`C3`/`C9`), so SC-PU-08 cancels the PR but does not expect the RF to become Cancelled.
