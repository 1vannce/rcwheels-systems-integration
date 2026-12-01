# 01 — Requisition (RQ)

**Scope:** Requisition Form, approval, rejection/resubmission, urgency, reservations, connector A/B/D/F, and the requester side of acceptance. Inventory stock math and delivery returns are proven in `02-inventory.md` and `04-delivery.md`; this file proves the requisition rules and the handoffs.

**Read first:** [README.md](README.md) for actors, seed stock, conventions, and success factors. [CONFLICTS.md](CONFLICTS.md) for C1 (stock-check timing), C2 (For Delivery gate), C3 (requisition cancellation, accepted prototype limit), C4 (reorder PR), and C8 (urgent reason).

---

## 1. Branch map

| ID | Branch / terminal | Outcomes | BR-IDs |
|---|---|---|---|
| RQ-D1 | Required fields and submitter valid? | no → correct and resubmit; yes → save RF | BR-RQ-01, BR-RQ-02 |
| RQ-D2 | Urgent? | yes → priority queue; no → normal queue | BR-RQ-03 |
| RQ-D3 | Stock available? | all / some / none-or-short | BR-RQ-07, BR-RQ-08, BR-RQ-09, BR-IN-06, BR-PU-01 |
| RQ-D4 | Approver decision | approve / partial approve / reject with reason | BR-RQ-04, BR-RQ-05, BR-RQ-06, BR-AC-06, BR-AC-07 |
| RQ-D5 | Approver cancels remaining balance? | yes → Cancelled (accepted limit); no → continue | BR-RQ-13, BR-PU-11 |
| RQ-T1 | Fulfilled | every approved quantity accepted or cancelled | BR-RQ-11, BR-DL-12 |
| RQ-T2 | Rejected | resubmittable; earlier history retained | BR-RQ-05, BR-RQ-06 |
| RQ-T3 | Cancelled | accepted limit; no header-cancel code. A dead PR can close separately (BR-PU-14) | BR-RQ-13 |
| RQ-C-A | Connector A out | approved RF in Inventory queue; no reservation | BR-RQ-07, BR-RQ-16 |
| RQ-C-B | Connector B out | PR for uncovered quantity only | BR-RQ-09, BR-PU-01, BR-PU-02 |
| RQ-C-D | Connector D in | received stock flags request for recheck | BR-RQ-12, BR-IN-05, BR-SR-10 |
| RQ-C-F | Connector F in | remaining or replacement need returns to Inventory | BR-DL-11 |

**Approvals:** A1 requisition approver (BR-RQ-04 to 06, BR-AC-06/07); A2 Accounting PO approval is tested in `03-purchasing.md`. A requisition approval never authorizes spending (BR-RQ-16).

---

## 2. Scenario index

| ID | Title | Category | Status |
|---|---|---|---|
| QA-RQ-01 | In-stock RF to Fulfilled | Happy | Built (must pass) |
| QA-RQ-02 | Partial approval, partial reservation, shortage PR | Alternate | Built (must pass) |
| QA-RQ-03 | Reject with reason, correct, resubmit | Exception | Built (must pass) |
| QA-RQ-04 | Urgent request moves up the queue without skipping steps | Alternate | Built (must pass) |
| QA-RQ-05 | Submit on behalf of a mechanic; the mechanic signs the AR | Alternate / AC | Built (must pass) |
| QA-RQ-06 | Required-field and quantity validation | Negative / Boundary | Built (must pass) |
| QA-RQ-07 | Connector A: approved RF queue, no reserve and no spend | Handoff / Negative | Built (must pass) |
| QA-RQ-08 | Shortage → Awaiting Stock → one PR for the uncovered quantity | Alternate / Handoff | Built (must pass) |
| QA-RQ-09 | Assigned approver, self-approval, account and role access | Permission / AC | Built (must pass) |
| QA-RQ-10 | Approver cancels the remaining balance; PO stays | Exception | Accepted limit (not built) |
| QA-RQ-11 | Double approval and double resubmission | Concurrency / Idempotency | Built (must pass) |
| QA-RQ-12 | History, audit, notifications, timeline, account admin | Records / GN | Built + Planned |

---

## 3. Scenarios

### QA-RQ-01 — In-stock RF to Fulfilled

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-01, 02, 04, 05, 07, 08, 09, 10, 11, 15, 16; BR-IN-04, 06, 07; BR-DL-03, 04, 05, 12; BR-AC-03, 05, 07; BR-GN-01, 03, 04, 05, 08 |
| Flow branch | RQ-D1 yes → RQ-D4 approve → Connector A → reserve → AR → Connector C → accept → Fulfilled |
| Actor / role | REQ-ROSA / requester; APPR-MARITES / requisition approver; CUST-LIZA / Inventory Custodian |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; TIRE-1956515 usable 14.000; no reservation on it.

**Steps**
1. REQ-ROSA submits an RF for TIRE-1956515 × 4.000, purpose “QA in-stock flow”, delivery date tomorrow, location “Main workshop” → Expected: RF `pending_approval`; line requested 4.000; history from null to Pending Approval; APPR-MARITES notified. Status: Pending Approval.
2. APPR-MARITES approves 4.000 → Expected: RF `approved`; approved 4.000; custodian queue shows it (connector A); no stock change. Status: Approved.
3. CUST-LIZA reserves 4.000 → Expected: active reservation 4.000; reserved 4.000; available 10.000; usable still 14.000. Status: Approved.
4. CUST-LIZA prepares the AR for 4.000, delivery person `OPS-ARNEL` → Expected: dispatch `prepared`; one AR; RF `for_delivery`; history row; delivery role notified. Status: For Delivery.
5. CUST-LIZA dispatches → Expected: usable 10.000; reserved 0.000; in transit 4.000; dispatch `dispatched`; RF `out_for_delivery`. Status: Out for Delivery.
6. REQ-ROSA accepts 4.000 and signs → Expected: accepted 4.000; in transit 0.000; usable stays 10.000; AR signed by Rosa with timestamp; RF `delivered`. Status: Delivered.
7. APPR-MARITES marks Fulfilled → Expected: RF `fulfilled`; history row; requester notified. Status: Fulfilled.

**Success factor checks**
- [ ] SF-01 RF status sequence is Pending Approval → Approved → For Delivery → Out for Delivery → Delivered → Fulfilled.
- [ ] SF-02 requested 4.000, approved 4.000, reserved 4.000, dispatched 4.000, accepted 4.000, returned 0.000, cancelled 0.000, outstanding 0.000.
- [ ] SF-03 usable 14.000 → 14.000 → 10.000 → 10.000; reserved 0 → 4.000 → 0; damaged and hold unchanged at 0.000; available 10.000 at the end.
- [ ] SF-04 in transit 4.000 after dispatch, 0.000 after acceptance.
- [ ] SF-05 N/A — no receipt and no value-changing event; average cost stays 0.0000.
- [ ] SF-06 history has submit, approve, prepare AR, dispatch, acceptance, Fulfilled; reserve and full reservation create no status change.
- [ ] SF-07 audit entries exist for submit, approve, reserve, prepare AR, dispatch, accept, fulfil.
- [ ] SF-08 requester and custodian notifications reach the right accounts; no email.
- [ ] SF-09 connector A only queues; connector C only queues the dispatch and AR; no extra stock movement.
- [ ] SF-10 event keys `reserve:*`, `dispatch:<dispatchLineId>`, `acceptance:ar:<arId>:line:<dispatchLineId>` each post once.
- [ ] SF-11 no PR, no PO, and no purchase approval is created; no damaged or hold movement.
- [ ] SF-12 each action commits one transaction; no orphan dispatch, history, or audit row.

---

### QA-RQ-02 — Partial approval, partial reservation, shortage PR

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-05, 08, 09, 10; BR-IN-06, 08; BR-PU-01, 02, 03 |
| Flow branch | RQ-D4 partial approve → RQ-D3 some available → Awaiting Stock → Connector B |
| Actor / role | REQ-ROSA; APPR-MARITES; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; TIRE-1757013 usable 8.000 with the seeded 2.000 reservation; available 6.000.

**Steps**
1. REQ-ROSA submits TIRE-1757013 × 10.000 → Expected: Pending Approval. Status: Pending Approval.
2. APPR-MARITES approves 8.000, not 10.000 → Expected: approved 8.000; requested stays 10.000. Status: Approved.
3. CUST-LIZA reserves 6.000 → Expected: reserved 6.000; available 0.000; RF `awaiting_stock` because 2.000 is still unreserved. Status: Awaiting Stock.
4. CUST-LIZA creates a PR for 2.000 → Expected: one PR Open, linked to the RF line; purchasing queue shows it; no stock change. Status: Awaiting Stock.
5. CUST-LIZA tries to create a second PR for the same line → Expected: blocked “an open purchase request already covers this line”; blocked audit written.
6. CUST-LIZA tries to reserve 3.000 more → Expected: blocked; only 2.000 reservable. Status: Awaiting Stock.

**Success factor checks**
- [ ] SF-01 statuses Pending Approval → Approved → Awaiting Stock.
- [ ] SF-02 requested 10.000, approved 8.000, reserved 6.000, dispatched 0.000, accepted 0.000, returned 0.000, cancelled 0.000, outstanding 8.000, unissued 8.000, reservable 2.000.
- [ ] SF-03 usable 8.000; reserved 2.000 seeded + 6.000 new = 8.000; available 0.000; damaged/hold unchanged.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 approve and awaiting-stock history rows have actor, time, from, to, reason.
- [ ] SF-07 audit entries for approve, reserve, PR create, and both blocked attempts.
- [ ] SF-08 approver, custodian, and purchasing role notifications are correct; no email.
- [ ] SF-09 connector B creates a PR queue item only; no reservation and no stock movement.
- [ ] SF-10 `reserve:*` posts once; the second PR attempt is refused before insert.
- [ ] SF-11 no PO, no PO approval, and no second open PR.
- [ ] SF-12 the blocked PR and reserve attempts leave no PR line, reservation, or movement.

---

### QA-RQ-03 — Reject with reason, correct, resubmit

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-05, 06, 15; BR-GN-02, 03, 04 |
| Flow branch | RQ-D4 reject → RQ-T2 Rejected → correct and resubmit → RQ-D4 approve |
| Actor / role | REQ-ROSA; APPR-MARITES |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; LUG-M12 available 96.000.

**Steps**
1. REQ-ROSA submits LUG-M12 × 5.000 → Expected: Pending Approval. Status: Pending Approval.
2. APPR-MARITES rejects with reason “Wrong item for this job” → Expected: `rejected`; reason stored; requester notified; no reservation. Status: Rejected.
3. REQ-ROSA opens the rejected request and resubmits with WEIGHT-10G × 5.000 → Expected: `pending_approval`; draft lines replaced; old rejection decision remains in header history; no reservation or PO referenced the old lines. Status: Pending Approval.
4. APPR-MARITES approves 5.000 → Expected: `approved`; history shows both decisions. Status: Approved.
5. Check the status history → Expected: submit, reject, resubmit, approve; no row overwritten or deleted.

**Success factor checks**
- [ ] SF-01 Rejected is a terminal wait, not a closed record; resubmit returns to Pending Approval.
- [ ] SF-02 requested 5.000 on the corrected item; approved 5.000; all other quantities 0.000.
- [ ] SF-03 no balance changed during reject or resubmit.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 every history row has who, when, from, to, reason; rejection reason is retained.
- [ ] SF-07 audit entries for reject and resubmit; no audit deletion.
- [ ] SF-08 requester notified on rejection and approval; no email.
- [ ] SF-09 N/A — no connector crossed.
- [ ] SF-10 resubmit creates a new history entry; it does not reuse or edit the rejection row.
- [ ] SF-11 the rejection decision and reason remain in status history; the replaced draft lines had no reservation or PO; no stock reserved.
- [ ] SF-12 a failed resubmit leaves the request Rejected with its original history.

---

### QA-RQ-04 — Urgent request moves up the queue without skipping steps

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-03, 04, 05; BR-GN-04 |
| Flow branch | RQ-D2 urgent yes → approval queue first → RQ-D4 |
| Actor / role | REQ-ROSA; APPR-MARITES |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; VALVE-TR413 and RIM-15ALLOY available.

**Steps**
1. REQ-ROSA submits a normal RF for RIM-15ALLOY × 1.000 → Expected: Pending Approval.
2. REQ-ROSA submits an urgent RF for VALVE-TR413 × 2.000 → Expected: Pending Approval; urgent flag set.
3. APPR-MARITES opens the approval queue → Expected: urgent request appears before the older normal request.
4. APPR-MARITES rejects the urgent request with a reason → Expected: urgent flag does not bypass approval; status Rejected.
5. APPR-MARITES approves the normal request → Expected: normal flow proceeds.

**Success factor checks**
- [ ] SF-01 urgent request is still Pending Approval and still requires a decision.
- [ ] SF-02 requested quantities are unchanged by urgency.
- [ ] SF-03 no stock changed at submission.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 history records the urgent decision with the same detail as a normal decision.
- [ ] SF-07 audit entries exist for both submissions and both decisions.
- [ ] SF-08 approver notification marks urgency; requester gets the decision notice; no email.
- [ ] SF-09 N/A — connector A is not reached by the rejected urgent request.
- [ ] SF-10 each submission has its own RF number; no duplicate.
- [ ] SF-11 urgency does not bypass the stock check, approval, reservation, AR, or acceptance.
- [ ] SF-12 a rejected urgent request leaves no reservation or dispatch.

---

### QA-RQ-05 — Submit on behalf of a mechanic; the mechanic signs the AR

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-01; BR-AC-05; BR-DL-05; BR-AC-03 |
| Flow branch | RQ-D1 on-behalf → approve → reserve → AR → accept by mechanic |
| Actor / role | REQ-ROSA; MECH-DANTE; APPR-RAMON; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; WEIGHT-10G available 250.000; MECH-DANTE is an active mechanic with approver APPR-RAMON.

**Steps**
1. REQ-ROSA submits an RF on behalf of MECH-DANTE for WEIGHT-10G × 3.000 → Expected: submittedBy Rosa, requestedFor Dante; approver APPR-RAMON; Pending Approval.
2. APPR-RAMON approves 3.000 → Expected: Approved; custodian queue.
3. CUST-LIZA reserves, prepares the AR, and dispatches 3.000 → Expected: Out for Delivery; AR unsigned.
4. REQ-ROSA tries to sign the AR → Expected: blocked; only the requester (Dante) may sign.
5. MECH-DANTE signs and accepts 3.000 → Expected: AR signed by Dante; RF Delivered.
6. APPR-RAMON marks Fulfilled → Expected: Fulfilled.

**Success factor checks**
- [ ] SF-01 request moves through the normal status sequence.
- [ ] SF-02 requested/approved/reserved/dispatched/accepted all 3.000; outstanding 0.000.
- [ ] SF-03 usable 250.000 → 247.000 at dispatch; no change at acceptance; reserved returns to 0.
- [ ] SF-04 in transit 3.000 then 0.000.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 history records both identities and the approver.
- [ ] SF-07 audit for submit-on-behalf, accept, and the blocked Rosa signature.
- [ ] SF-08 Dante/Ramon notifications use the correct accounts; no email.
- [ ] SF-09 connectors A and C only queue; no extra stock movement.
- [ ] SF-10 acceptance event key is per AR line and posts once.
- [ ] SF-11 Rosa cannot sign; the submitter identity is not rewritten to Dante.
- [ ] SF-12 the blocked signature leaves the AR unsigned and no acceptance movement.

---

### QA-RQ-06 — Required-field and quantity validation

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-02; BR-IN-03 |
| Flow branch | RQ-D1 no → show errors → correct |
| Actor / role | REQ-ROSA |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; at least one item exists.

**Steps**
1. Submit with no lines → Expected: blocked “Add at least one item”; no RF.
2. Submit with blank purpose → Expected: blocked; no RF.
3. Submit with delivery date yesterday (Asia/Manila) → Expected: blocked “Delivery date cannot be in the past”.
4. Submit with quantity `0` → Expected: blocked.
5. Submit with quantity `0.0005` → Expected: blocked; more than 3 decimals.
6. Submit the same item twice → Expected: blocked “Each item may appear only once”.
7. Submit quantity `0.001` on VALVE-TR413 → Expected: accepted; Pending Approval; line 0.001.
8. Read the audit log → Expected: no record was created by the invalid attempts; the valid attempt has one submit audit.

**Success factor checks**
- [ ] SF-01 only the valid submission creates an RF.
- [ ] SF-02 valid line is 0.001; no partial invalid lines are stored.
- [ ] SF-03 no stock changed by any submission.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 the valid RF has one history row; invalid attempts have none.
- [ ] SF-07 the valid submit is audited; validation failures are not business events.
- [ ] SF-08 approver is notified only for the valid RF; no email.
- [ ] SF-09 N/A — no connector on a pending request.
- [ ] SF-10 one submit event per valid RF; no duplicate from double-clicking.
- [ ] SF-11 no invalid line, zero quantity, or past date is stored.
- [ ] SF-12 invalid submissions leave no header, line, history, or audit row.

---

### QA-RQ-07 — Connector A: approved RF queue, no reserve and no spend

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-07, 16; BR-PU-03; BR-IN-06; BR-GN-01, 03, 04 |
| Flow branch | RQ-D4 approve → Connector A → Inventory queue |
| Actor / role | REQ-ROSA; APPR-MARITES; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; TIRE-1956515 available 14.000.

**Steps**
1. Submit and approve TIRE-1956515 × 2.000 → Expected: Approved.
2. Open the Inventory issue queue as CUST-LIZA → Expected: the request appears.
3. Check the reservation and balance → Expected: reserved 0.000; usable 14.000; available 14.000.
4. Check Purchasing and Accounting → Expected: no PR, no PO, no approval task.
5. Check the custodian notification → Expected: one “approved and ready for stock check” notice.

**Success factor checks**
- [ ] SF-01 status is Approved; not For Delivery or Awaiting Stock.
- [ ] SF-02 approved 2.000; reserved 0.000; outstanding 2.000.
- [ ] SF-03 no balance changed; available 14.000.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 approve history row exists.
- [ ] SF-07 approve audit exists.
- [ ] SF-08 custodian notification exists; no email.
- [ ] SF-09 connector A is a queue item only; no reservation or stock movement.
- [ ] SF-10 no stock event is created by approval.
- [ ] SF-11 no PR, PO, or purchase approval is created; requisition approval is not spend approval.
- [ ] SF-12 N/A — no failed event in this path.

---

### QA-RQ-08 — Shortage → Awaiting Stock → one PR for the uncovered quantity

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-07, 08, 09, 12; BR-PU-01, 02, 03; BR-SR-10; BR-IN-06 |
| Flow branch | RQ-D3 none-or-short → Awaiting Stock → Connector B → Purchasing |
| Actor / role | REQ-ROSA; APPR-MARITES; CUST-LIZA; PUR-CARLA |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; TIRE-1757013 available 6.000 after the seeded 2.000 reservation.

**Steps**
1. Submit and approve TIRE-1757013 × 10.000 → Expected: Approved.
2. CUST-LIZA reserves 6.000 → Expected: Awaiting Stock; reservable 4.000.
3. CUST-LIZA creates a shortage PR for 4.000 → Expected: one PR Open, linked to the RF line; Purchasing queue.
4. PUR-CARLA opens the PR → Expected: shows 4.000 requested, 0.000 ordered, 4.000 unordered.
5. CUST-LIZA tries to raise 5.000 on a new PR → Expected: blocked; only 4.000 uncovered.
6. After the PR becomes a placed PO, post a supplier receipt (see QA-SR-09) → Expected: connector D flags the request for recheck; no automatic reservation or fulfilment.

**Success factor checks**
- [ ] SF-01 Approved → Awaiting Stock; PR stays Open until covered.
- [ ] SF-02 approved 10.000, reserved 6.000, accepted 0.000, outstanding 10.000, unissued 10.000, reservable 4.000.
- [ ] SF-03 usable 8.000; reserved 8.000 (2 seeded + 6); available 0.000.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 awaiting-stock history has reason “Stock shortfall” or the custodian’s note.
- [ ] SF-07 audit for reserve and PR create; blocked second PR audited.
- [ ] SF-08 purchasing role notified of the PR; no email.
- [ ] SF-09 connector B creates a PR queue item only; connector D flags only; no stock movement.
- [ ] SF-10 PR create is one event; the line cannot appear twice in one PR.
- [ ] SF-11 no stock is reserved beyond available; no PO is created by the PR.
- [ ] SF-12 a failed PR attempt leaves no PR header or line.

---

### QA-RQ-09 — Assigned approver, self-approval, account and role access

| Field | Value |
|---|---|
| BR-IDs | BR-AC-01, 02, 03, 04, 06, 07, 09; BR-RQ-04, 05; BR-GN-03, 04 |
| Flow branch | RQ-D4 approver guard; AC role and record guard |
| Actor / role | REQ-ROSA; APPR-MARITES; APPR-RAMON; ADMIN-GRACE |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; Rosa’s approver is Marites; mechanics route to Ramon.

**Steps**
1. Submit an RF as REQ-ROSA → Expected: only APPR-MARITES may decide.
2. Sign in as APPR-RAMON and try to approve Rosa’s RF → Expected: blocked “Only the assigned approver”; blocked audit.
3. Sign in as APPR-MARITES and approve → Expected: allowed.
4. Sign in as REQ-ROSA and try to open the approval queue URL → Expected: forbidden page; blocked audit.
5. Sign in as ADMIN-GRACE and open the approval queue → Expected: screen opens (accepted admin limit); try to approve → blocked by role.
6. Inspect the browser session and database → Expected: Supabase owns the credential; `users` has no password column; one role per user.
7. Review each role’s menu → Expected: it matches the role map; record the admin exception.

**Success factor checks**
- [ ] SF-01 the RF remains Pending Approval after the wrong approver attempt.
- [ ] SF-02 approved quantity is unchanged by the blocked attempt.
- [ ] SF-03 no stock changed.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 no history row is written for the blocked decision.
- [ ] SF-07 blocked approve and blocked screen access each have an audit row outside the failed transaction.
- [ ] SF-08 requester is notified only after the valid approval; no email.
- [ ] SF-09 N/A — no connector crossed by the blocked attempt.
- [ ] SF-10 a single decision event; a retry after the block cannot duplicate approval.
- [ ] SF-11 wrong approver, wrong role, and admin action attempts do not change status.
- [ ] SF-12 the blocked attempt leaves no status history or reservation.

**Note:** one role per user makes literal self-approval structurally impossible. The explicit self-check in `requisition.approve` is defense-in-depth; record it as built but unreachable through the seeded role model.

---

### QA-RQ-10 — Approver cancels the remaining balance; PO stays

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-13; BR-PU-11; BR-DL-10 |
| Flow branch | RQ-D5 cancel remaining → Cancelled; PO unchanged |
| Actor / role | APPR-MARITES; CUST-LIZA; ACCT-PAOLO |
| Status | Accepted prototype limit (not built) |

**Preconditions**
- An approved RF with 4.000 reserved and a linked placed PO for the uncovered 4.000.
- Expected behavior follows proposal §2: cancel the remaining balance with a reason, release unused reservations, keep the PO.

**Steps**
1. APPR-MARITES opens the RF and chooses “Cancel remaining balance” → Expected: a reason is required; cancellation is recorded.
2. Confirm the line quantities → Expected: cancelled 4.000; accepted/dispatched history retained.
3. Confirm reservations → Expected: unused reservation released; reserved stock returns to available.
4. Confirm the PO → Expected: the linked PO is not cancelled and its balance is unchanged.
5. Confirm the RF → Expected: status Cancelled; requester notified.

**Success factor checks**
- [ ] SF-01 RF status becomes Cancelled.
- [ ] SF-02 cancelled quantity is recorded; accepted and dispatched history unchanged.
- [ ] SF-03 released reservation returns stock to available; no usable quantity is lost.
- [ ] SF-04 N/A — no new dispatch.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 cancellation history has actor, time, reason.
- [ ] SF-07 cancellation audit exists.
- [ ] SF-08 requester and purchasing are notified; no email.
- [ ] SF-09 no connector stock movement; the PO stays with Purchasing/Receiving.
- [ ] SF-10 one cancellation event; a repeat is refused.
- [ ] SF-11 the PO is not cancelled, and accepted/dispatched quantities are not erased.
- [ ] SF-12 a failed cancellation leaves the request and reservation unchanged.

**Current code:** no requisition-header action or screen exists. Do not count this scenario as a pass; record it as the accepted C3/C9 limit. Purchasing Staff can separately cancel a dead PR under BR-PU-14, but that closes only the purchasing demand and does not cancel the RF or release reservations.

---

### QA-RQ-11 — Double approval and double resubmission

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-05, 06, 15; BR-GN-01, 03, 04 |
| Flow branch | RQ-D4 twice; RQ-T2 → resubmit twice |
| Actor / role | REQ-ROSA; APPR-MARITES; APPR-RAMON |
| Status | Built (must pass) |

**Preconditions**
- One Pending Approval RF for RIM-15ALLOY × 2.000.
- One Rejected RF for LUG-M12 × 3.000.

**Steps**
1. Open the pending RF in two sessions and approve from both → Expected: first succeeds; second blocked “Only a pending request can be decided”.
2. Check the status and history → Expected: one Approved status; one approve history row.
3. Open the rejected RF and resubmit from two sessions → Expected: first succeeds; second blocked because the status is no longer Rejected.
4. Check the history → Expected: one resubmit row; the rejection row remains.
5. Check the audit log → Expected: both blocked attempts have audit entries.

**Success factor checks**
- [ ] SF-01 one valid transition per event; no double status.
- [ ] SF-02 approved quantity is written once; no duplicate line.
- [ ] SF-03 no stock changed by the approval race.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 exactly one history row per successful transition.
- [ ] SF-07 blocked duplicate attempts are audited.
- [ ] SF-08 no duplicate notification to the requester; no email.
- [ ] SF-09 N/A — no connector on these actions.
- [ ] SF-10 event keys/row locks prevent a double post.
- [ ] SF-11 the second attempt does not alter approvedBy, timestamp, or quantities.
- [ ] SF-12 each failed duplicate leaves no partial history or audit inside the rolled-back event.

---

### QA-RQ-12 — History, audit, notifications, timeline, account admin

| Field | Value |
|---|---|
| BR-IDs | BR-RQ-15; BR-GN-01, 02, 03, 04, 05; BR-GN-07; BR-AC-08; BR-AC-02 |
| Flow branch | Every RF event; timeline and admin are separate planned surfaces |
| Actor / role | REQ-ROSA; APPR-MARITES; CUST-LIZA; ADMIN-GRACE |
| Status | Built (must pass) for history/audit/notifications; Planned (pending) for timeline and account admin |

**Preconditions**
- One RF can be walked from submit to Fulfilled (reuse QA-RQ-01).

**Steps**
1. Walk submit → approve → reserve → prepare AR → dispatch → accept → fulfil → Expected: each event writes history (when status changes), audit, and notifications.
2. Check each status history row → Expected: who, when, from, to, reason; append-only.
3. Check each audit row → Expected: actor, entity, action, details; no row edited or deleted.
4. Check notifications → Expected: in-system only; the correct user or role; no email.
5. Open `/timeline` → Expected: placeholder (planned).
6. Sign in as ADMIN-GRACE and look for account management → Expected: no screen (planned).

**Success factor checks**
- [ ] SF-01 the status sequence matches the recorded history.
- [ ] SF-02 line quantities match the history at each step.
- [ ] SF-03 balances match the audit and movement rows.
- [ ] SF-04 in-transit matches the dispatch and acceptance rows.
- [ ] SF-05 any value-changing event has a matching average-cost change.
- [ ] SF-06 every status change has a complete history row; non-status events are not forced into history.
- [ ] SF-07 every event and blocked action has an audit entry.
- [ ] SF-08 notifications are in-system, addressed correctly, and email-free.
- [ ] SF-09 connectors create queue items or flags only.
- [ ] SF-10 one event key per stock event; no duplicate.
- [ ] SF-11 history rows are never updated or deleted.
- [ ] SF-12 a failed event leaves no partial history, audit, or notification.

**Planned checks:** request timeline (BR-GN-07) and account administration/deactivation (BR-AC-08) are marked pending and excluded from sign-off.

---

## 4. Module exit criteria

- [ ] Every Built RQ scenario passes.
- [ ] Connectors A, B, D, and F have evidence.
- [ ] All RQ BR-IDs are covered in [TRACEABILITY.md](TRACEABILITY.md).
- [ ] C1, C2, C3, C8, and C9 are recorded in [CONFLICTS.md](CONFLICTS.md).
- [ ] Planned checks are recorded and not counted as failures.
