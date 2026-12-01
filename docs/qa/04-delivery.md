# 04 — Internal Delivery (DL)

**Scope:** dispatch release, Acknowledgement Receipt signing, partial acceptance, RDRs, returns, return inspection, replacement/cancellation, Fulfilled, read-only delivery access, and connectors C/F.

**Read first:** [README.md](README.md) for actors, seed data, fixtures, conventions, and success factors. [CONFLICTS.md](CONFLICTS.md) for C3 (requisition cancellation/release, accepted prototype limit), C10 (partial acceptance), C14 (Delivered wording), and C11 (admin screens).

---

## 1. Branch map

| ID | Branch / terminal | Outcomes | BR-IDs |
|---|---|---|---|
| DL-D1 | Active reservation for each line and quantity within it? | no → blocked; yes → dispatch | BR-DL-01, BR-IN-07, BR-IN-08 |
| DL-D2 | Requester inspection correct? | yes → accept; no → RDR | BR-DL-04, BR-DL-07 |
| DL-D3 | Accept / reject / split | accepted + rejected = in-transit | BR-DL-04, BR-DL-06 |
| DL-D4 | Signer is the requester? | no → blocked; yes → sign AR | BR-DL-05, BR-AC-05 |
| DL-D5 | Return inspection | usable / damaged / uncertain | BR-DL-09, BR-IN-12 |
| DL-D6 | Approver decision | replace → F; cancel → quantity cancelled | BR-DL-10 |
| DL-D7 | All required accepted or cancelled? | yes → Fulfilled; no → F | BR-DL-11, BR-DL-12, BR-RQ-11 |
| DL-T1 | AR signed | identity and time stored | BR-DL-05 |
| DL-T2 | Fulfilled | terminal | BR-DL-12, BR-RQ-11 |
| DL-T3 | Pending Resolution | open RDR; never Rejected | BR-DL-07, BR-RQ-14 |
| DL-T4 | Replacement Approved | need returns to Inventory | BR-DL-10, BR-DL-11 |
| DL-T5 | Held stock | unavailable until inspected | BR-DL-09, BR-IN-12 |
| DL-C-C | Connector C in | dispatch and prepared AR | BR-DL-03 |
| DL-C-F | Connector F out | remaining or replacement need | BR-DL-11 |

**Approvals:** the requisition approver decides replacement or cancellation (BR-DL-10); the Inventory Custodian prepares and releases the dispatch; the requester signs the AR.

---

## 2. Scenario index

| ID | Title | Category | Status |
|---|---|---|---|
| QA-DL-01 | Dispatch only reserved stock; partial dispatch; connector C | Happy / Handoff | Built (must pass) |
| QA-DL-02 | Requester accepts and signs the AR; no stock change | Happy | Built (must pass) |
| QA-DL-03 | Partial acceptance and rejection split; connector F | Alternate / Boundary | Built (must pass) |
| QA-DL-04 | Rejection → RDR → Pending Resolution, never Rejected | Exception | Built (must pass) |
| QA-DL-05 | Return goes to Held, ≤ in-transit, posted once | Happy / Boundary | Built (must pass) |
| QA-DL-06 | Return inspected usable, damaged, uncertain | Alternate | Built (must pass) |
| QA-DL-07 | Approver replaces via connector F; remaining need reissued | Alternate / Handoff | Built (must pass) |
| QA-DL-08 | Approver cancels quantity; Fulfilled when all accepted/cancelled | Alternate | Built (must pass) |
| QA-DL-09 | Fulfilled guard blocks outstanding quantity | Negative | Built (must pass) |
| QA-DL-10 | Wrong signer, role separation, delivery read-only scope | Permission / AC | Built (must pass) |
| QA-DL-11 | Double acceptance, double return, double signing | Concurrency / Idempotency | Built (must pass) |
| QA-DL-12 | Blocked audit survives rollback; notifications; transaction integrity | Records / GN | Built (must pass) |

---

## 3. Scenarios

### QA-DL-01 — Dispatch only reserved stock; partial dispatch; connector C

| Field | Value |
|---|---|
| BR-IDs | BR-DL-01, 02, 03; BR-IN-07, 08 |
| Flow branch | DL-D1 yes → dispatch → Connector C |
| Actor / role | CUST-LIZA; OPS-ARNEL |
| Status | Built (must pass) |

**Preconditions**
- FIX-RF-4: RF Approved with 4.000 reserved on TIRE-1956515; usable 14.000.

**Steps**
1. CUST-LIZA prepares an AR for 2.000, delivery person `OPS-ARNEL` → Expected: dispatch `prepared`; one AR; RF For Delivery; stock unchanged; in transit 0.000.
2. Open the Internal Delivery queue as OPS-ARNEL → Expected: the prepared dispatch does **not** appear yet; only dispatched, unsigned ARs appear.
3. Try to prepare a second AR before dispatching the first → Expected: blocked; one open AR at a time.
4. CUST-LIZA dispatches → Expected: usable 12.000; reserved 2.000; in transit 2.000; RF Out for Delivery; queue now shows it.
5. Try to prepare an AR for 3.000 on the remaining reservation → Expected: blocked; only 2.000 reserved.
6. Prepare and dispatch the remaining 2.000 → Expected: usable 10.000; reserved 0.000; in transit 4.000.

**Success factor checks**
- [ ] SF-01 RF For Delivery after AR prep; Out for Delivery after dispatch.
- [ ] SF-02 dispatched 2.000 then 4.000 total; accepted 0.000; outstanding 4.000.
- [ ] SF-03 usable 14.000 → 12.000 → 10.000; reserved 4.000 → 2.000 → 0.000; available stays 10.000 after the first dispatch.
- [ ] SF-04 in transit 0 → 2.000 → 4.000.
- [ ] SF-05 dispatch movements use the current average cost.
- [ ] SF-06 prepare-AR and dispatch history rows exist.
- [ ] SF-07 prepare, dispatch, and blocked second-AR audits exist.
- [ ] SF-08 delivery role notified at prep; requester notified at dispatch; no email.
- [ ] SF-09 connector C queues the dispatch/AR only after dispatch; no stock moved by the queue.
- [ ] SF-10 one `dispatch:<dispatchLineId>` per line; the remainder keeps its own reservation.
- [ ] SF-11 no dispatch above reservation; no second open AR.
- [ ] SF-12 a failed second-AR attempt leaves the first dispatch intact and no partial dispatch.

---

### QA-DL-02 — Requester accepts and signs the AR; no stock change

| Field | Value |
|---|---|
| BR-IDs | BR-DL-04, 05, 06; BR-IN-04; BR-AC-05 |
| Flow branch | DL-D2 accept → DL-T1 AR signed |
| Actor / role | REQ-ROSA; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- FIX-DISPATCH-4: 4.000 in transit; AR unsigned.

**Steps**
1. REQ-ROSA opens Acceptance and AR signing → Expected: the delivery is listed with item, sent 4.000, accepted 0.000, returned 0.000.
2. Accept 4.000, reject 0.000, sign → Expected: AR signed by Rosa with timestamp; RF Delivered; in transit 0.000.
3. Check stock → Expected: usable stays 10.000; no second deduction.
4. Check the AR → Expected: `signed_by = Rosa`, `signed_at` set; no drawn signature.
5. Try to sign again → Expected: blocked “already signed”.

**Success factor checks**
- [ ] SF-01 RF Out for Delivery → Delivered.
- [ ] SF-02 accepted 4.000; returned 0.000; outstanding 0.000.
- [ ] SF-03 usable 10.000 before and after acceptance; reserved 0.000.
- [ ] SF-04 in transit 4.000 → 0.000.
- [ ] SF-05 acceptance does not change value.
- [ ] SF-06 acceptance status history has actor/time/reason.
- [ ] SF-07 acceptance and duplicate-sign audits exist.
- [ ] SF-08 requester and approver notifications correct; no email.
- [ ] SF-09 connector C already delivered the queue item; acceptance adds no stock.
- [ ] SF-10 `acceptance:ar:<id>:line:<id>` posts once.
- [ ] SF-11 acceptance deducts no stock and cannot exceed in-transit.
- [ ] SF-12 failed acceptance leaves the AR unsigned and in-transit unchanged.

---

### QA-DL-03 — Partial acceptance and rejection split; connector F

| Field | Value |
|---|---|
| BR-IDs | BR-DL-04, 06, 07, 11; BR-IN-08 |
| Flow branch | DL-D3 split → RDR → replacement need |
| Actor / role | REQ-ROSA; CUST-LIZA; APPR-MARITES |
| Status | Built (must pass) |

**Preconditions**
- FIX-DISPATCH-4: 4.000 in transit.

**Steps**
1. REQ-ROSA accepts 3.000 and rejects 1.000 with problem “Torn sidewall” → Expected: AR signed; accepted 3.000; RDR open for 1.000; RF Pending Resolution.
2. Check line quantities → Expected: dispatched 4.000, accepted 3.000, returned 0.000, outstanding 1.000, in transit 1.000.
3. Try to accept 1.000 more on the same AR → Expected: blocked; AR already signed.
4. APPR-MARITES resolves the RDR as replace → Expected: RDR Replacement Approved; RF still Out for Delivery until the rejected item is returned.
5. Return 1.000 into held stock → Expected: in transit 0.000; RF Approved; connector F need 1.000.
6. CUST-LIZA inspects the return as usable, then reserves and dispatches 1.000 → Expected: new AR for 1.000; usable decreases by 1.000.

**Success factor checks**
- [ ] SF-01 Pending Resolution → Replacement Approved → Approved → Out for Delivery.
- [ ] SF-02 accepted 3.000 + rejected 1.000 = sent 4.000; returned 1.000; outstanding 1.000 before replacement.
- [ ] SF-03 usable 10.000 → 9.000 at the replacement dispatch; held 1.000 then returned to usable.
- [ ] SF-04 in transit 4.000 → 1.000 → 0.000 → 1.000.
- [ ] SF-05 replacement dispatch at current average.
- [ ] SF-06 RDR, resolution, return, and reissue history/status rows correct.
- [ ] SF-07 accept, RDR, resolve, return, and reissue audits exist.
- [ ] SF-08 approver, custodian, and requester notifications correct; no email.
- [ ] SF-09 connector F is a queue item only; no automatic stock.
- [ ] SF-10 one acceptance per AR line; replacement dispatch has its own key.
- [ ] SF-11 the rejected quantity is never accepted twice; no over-issue beyond approved.
- [ ] SF-12 a failed acceptance leaves the AR unsigned and no RDR.

---

### QA-DL-04 — Rejection → RDR → Pending Resolution, never Rejected

| Field | Value |
|---|---|
| BR-IDs | BR-DL-07; BR-RQ-14; BR-GN-04 |
| Flow branch | DL-D2 no → DL-T3 |
| Actor / role | REQ-ROSA; APPR-MARITES |
| Status | Built (must pass) |

**Preconditions**
- FIX-DISPATCH-4.

**Steps**
1. Reject 1.000 with problem “Wrong specification” → Expected: RDR created; RF `pending_resolution`.
2. Check the RF status → Expected: not `rejected`; original approval remains.
3. Check the RDR → Expected: affected 1.000; problem and reporter; status `pending_resolution`.
4. Check the approver notification → Expected: “Decide on a replacement or cancellation”.
5. Try to mark the RF Fulfilled or Rejected while the RDR is open → Expected: blocked.

**Success factor checks**
- [ ] SF-01 Pending Resolution; never Rejected.
- [ ] SF-02 rejected 1.000; accepted quantity unaffected.
- [ ] SF-03 no stock change from rejection.
- [ ] SF-04 in transit still includes the rejected 1.000 until returned.
- [ ] SF-05 no value change.
- [ ] SF-06 status history records Pending Resolution with reason.
- [ ] SF-07 RDR and blocked Fulfilled/Rejected attempts audited.
- [ ] SF-08 approver and custodian notified; no email.
- [ ] SF-09 no connector stock movement.
- [ ] SF-10 one RDR per rejected line decision.
- [ ] SF-11 original approval is not changed to Rejected.
- [ ] SF-12 failed rejection leaves the AR unsigned and no RDR.

---

### QA-DL-05 — Return goes to Held, ≤ in-transit, posted once

| Field | Value |
|---|---|
| BR-IDs | BR-DL-08; BR-IN-12 |
| Flow branch | DL-T3 → return → DL-T5 held |
| Actor / role | OPS-ARNEL; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- An RDR for 2.000 on a dispatched line with 2.000 in transit.

**Steps**
1. OPS-ARNEL receives 1.000 → Expected: in transit 1.000; hold 1.000.
2. Try to receive 2.000 more → Expected: blocked; only 1.000 still outstanding on the RDR/in-transit.
3. Receive the remaining 1.000 → Expected: in transit 0.000; hold 2.000.
4. Try to receive the same return line again → Expected: blocked; return already posted.
5. Check the return line → Expected: returned 1.000 + 1.000; one movement per return line.

**Success factor checks**
- [ ] SF-01 RF remains Pending Resolution until the RDR is resolved.
- [ ] SF-02 returned 2.000; rejected/affected 2.000.
- [ ] SF-03 usable unchanged; hold 0 → 1.000 → 2.000.
- [ ] SF-04 in transit 2.000 → 1.000 → 0.000.
- [ ] SF-05 value unchanged by the return to hold.
- [ ] SF-06 return records receiver/time.
- [ ] SF-07 return and duplicate-block audits exist.
- [ ] SF-08 custodian notified when return is received; no email.
- [ ] SF-09 no connector.
- [ ] SF-10 `return:<returnLineId>` posts once.
- [ ] SF-11 return ≤ in-transit and ≤ RDR affected; no double return.
- [ ] SF-12 failed return leaves in-transit and hold unchanged.

---

### QA-DL-06 — Return inspected usable, damaged, uncertain

| Field | Value |
|---|---|
| BR-IDs | BR-DL-09; BR-IN-12 |
| Flow branch | DL-D5 |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- Three return lines of 1.000 each in hold on TIRE-1956515.

**Steps**
1. Inspect line 1 usable → Expected: hold −1.000; usable +1.000.
2. Inspect line 2 damaged → Expected: hold −1.000; damaged +1.000.
3. Inspect line 3 uncertain → Expected: hold stays; return status held.
4. Reinspect line 3 usable → Expected: hold −1.000; usable +1.000.
5. Try to inspect line 1 again → Expected: blocked; already inspected.
6. Inspect as OPS-ARNEL → Expected: forbidden; only Custodian.

**Success factor checks**
- [ ] SF-01 return status held until all lines inspected.
- [ ] SF-02 inspected quantities correct.
- [ ] SF-03 usable +2.000, damaged +1.000, hold 0.000 at the end.
- [ ] SF-04 N/A — no in-transit change at inspection.
- [ ] SF-05 value follows the original average.
- [ ] SF-06 inspection result stored per line.
- [ ] SF-07 inspection and blocked role/repeat audits exist.
- [ ] SF-08 no email.
- [ ] SF-09 no connector.
- [ ] SF-10 one inspection movement per line/result.
- [ ] SF-11 uncertain stock stays unavailable; no double inspection.
- [ ] SF-12 failed inspection leaves hold unchanged.

---

### QA-DL-07 — Approver replaces via connector F; remaining need reissued

| Field | Value |
|---|---|
| BR-IDs | BR-DL-10, 11; BR-RQ-09 |
| Flow branch | DL-D6 replace → Connector F → reserve/dispatch |
| Actor / role | APPR-MARITES; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- RDR for 1.000 on a 4.000 dispatch; rejected item already returned to hold and inspected usable; RF Approved with 1.000 unissued.

**Steps**
1. APPR-MARITES opens the RDR → Expected: replace/cancel choices; reason required.
2. Choose replace with note → Expected: RDR `replacement_approved`; RF Approved; custodian notified.
3. Check connector F → Expected: 1.000 need in the Inventory issue queue; no reservation yet.
4. CUST-LIZA reserves 1.000 → Expected: reserved 1.000; available decreases.
5. Prepare and dispatch 1.000 → Expected: new AR; RF Out for Delivery.
6. Requester accepts 1.000 → Expected: accepted total 4.000; RF Delivered; then Fulfilled.

**Success factor checks**
- [ ] SF-01 Replacement Approved → Approved → Out for Delivery → Delivered → Fulfilled.
- [ ] SF-02 rejected 1.000 is owed again; accepted 3.000 + new 1.000 = 4.000.
- [ ] SF-03 usable decreases by the replacement dispatch only; the earlier return already moved from hold to usable before step 1.
- [ ] SF-04 in transit 1.000 on the replacement dispatch.
- [ ] SF-05 replacement at current average.
- [ ] SF-06 RDR resolution and reissue history rows correct.
- [ ] SF-07 resolve, reserve, dispatch, accept audits exist.
- [ ] SF-08 custodian and requester notifications correct; no email.
- [ ] SF-09 connector F is a queue item only; no stock moved.
- [ ] SF-10 replacement dispatch has its own event keys.
- [ ] SF-11 the replacement does not duplicate the original accepted quantity.
- [ ] SF-12 failed resolution leaves the RDR pending and no need queued.

---

### QA-DL-08 — Approver cancels quantity; Fulfilled when all accepted/cancelled

| Field | Value |
|---|---|
| BR-IDs | BR-DL-10, 12; BR-RQ-11 |
| Flow branch | DL-D6 cancel → DL-D7 yes → Fulfilled |
| Actor / role | APPR-MARITES |
| Status | Built (must pass) |

**Preconditions**
- RDR for 1.000 on a 4.000 dispatch; 3.000 accepted; rejected 1.000 already returned to hold; RF Pending Resolution.

**Steps**
1. APPR-MARITES resolves the RDR as cancel with note → Expected: 1.000 cancelled on the line; RDR `cancelled`.
2. Check line quantities → Expected: approved 4.000, accepted 3.000, cancelled 1.000, outstanding 0.000.
3. Check RF → Expected: Delivered (all accepted or cancelled).
4. Mark Fulfilled → Expected: Fulfilled.
5. Try to mark Fulfilled again → Expected: blocked; already fulfilled.

**Success factor checks**
- [ ] SF-01 Pending Resolution → Delivered → Fulfilled.
- [ ] SF-02 accepted 3.000 + cancelled 1.000 = approved 4.000.
- [ ] SF-03 no stock change from cancellation.
- [ ] SF-04 in transit 0.000 after the return.
- [ ] SF-05 no value change.
- [ ] SF-06 cancellation and Fulfilled history rows correct.
- [ ] SF-07 resolve and fulfil audits exist.
- [ ] SF-08 requester notified of cancellation/fulfilment; no email.
- [ ] SF-09 no connector.
- [ ] SF-10 one cancellation and one fulfil event.
- [ ] SF-11 cancellation does not erase accepted quantity; Fulfilled does not bypass the check.
- [ ] SF-12 failed cancel/fulfil leaves the previous status and quantities.

---

### QA-DL-09 — Fulfilled guard blocks outstanding quantity

| Field | Value |
|---|---|
| BR-IDs | BR-DL-12; BR-RQ-11 |
| Flow branch | DL-D7 no → F |
| Actor / role | APPR-MARITES |
| Status | Built (must pass) |

**Preconditions**
- RF approved for 4.000; 3.000 dispatched and accepted; 1.000 never dispatched (unissued). Usable stock is available for the remainder.

**Steps**
1. APPR-MARITES tries to mark Fulfilled → Expected: blocked; the RF is Approved, not Delivered, and 1.000 is unissued.
2. CUST-LIZA reserves, prepares, and dispatches 1.000; REQ-ROSA accepts it → Expected: RF Delivered.
3. Mark Fulfilled → Expected: allowed.
4. Create another request with 2.000 approved, 1.000 accepted, 1.000 unissued → try Fulfilled → Expected: blocked.
5. Check statuses and history → Expected: no Fulfilled until every approved quantity is accepted or cancelled.

**Success factor checks**
- [ ] SF-01 no Fulfilled while outstanding/in-transit.
- [ ] SF-02 accepted + cancelled must equal approved.
- [ ] SF-03 no stock change from the block.
- [ ] SF-04 in-transit is zero before Fulfilled.
- [ ] SF-05 no value change.
- [ ] SF-06 no Fulfilled history row while blocked.
- [ ] SF-07 blocked fulfil attempts audited.
- [ ] SF-08 no false fulfilment notification; no email.
- [ ] SF-09 no connector.
- [ ] SF-10 one fulfil event.
- [ ] SF-11 Fulfilled never hides an outstanding quantity.
- [ ] SF-12 failed fulfil leaves the RF Delivered/Out for Delivery.

---

### QA-DL-10 — Wrong signer, role separation, delivery read-only scope

| Field | Value |
|---|---|
| BR-IDs | BR-DL-05, 13; BR-AC-03, 05; BR-GN-03, 04 |
| Flow branch | DL-D4 signer guard; record-level delivery visibility |
| Actor / role | REQ-ROSA; MECH-DANTE; OPS-ARNEL; ADMIN-GRACE |
| Status | Built (must pass) |

**Preconditions**
- FIX-DISPATCH-4 requested for REQ-ROSA.
- One older Fulfilled request and one Pending Approval request.

**Steps**
1. MECH-DANTE tries to open Rosa’s delivery in Acceptance → Expected: not listed; direct URL/action blocked.
2. REQ-ROSA signs → Expected: allowed.
3. OPS-ARNEL opens the request while For Delivery/Out for Delivery/Pending Resolution → Expected: read-only detail allowed.
4. OPS-ARNEL opens an earlier Pending Approval request → Expected: 404/hidden.
5. OPS-ARNEL opens a Fulfilled request → Expected: 404/hidden.
6. ADMIN-GRACE opens the acceptance screen → Expected: screen may open; signing still blocked by role.

**Success factor checks**
- [ ] SF-01 only the requester can move the delivery to Delivered.
- [ ] SF-02 no quantities change on refused attempts.
- [ ] SF-03 no stock change.
- [ ] SF-04 in-transit unchanged on refused attempts.
- [ ] SF-05 no value change.
- [ ] SF-06 no history row for refused signers.
- [ ] SF-07 refused signer and hidden-request attempts audited (where applicable).
- [ ] SF-08 no email.
- [ ] SF-09 no connector movement.
- [ ] SF-10 one acceptance event.
- [ ] SF-11 delivery staff cannot accept/sign; earlier and closed requests stay hidden.
- [ ] SF-12 refused attempts leave the AR unsigned.

---

### QA-DL-11 — Double acceptance, double return, double signing

| Field | Value |
|---|---|
| BR-IDs | BR-DL-06, 08; BR-IN-02 |
| Flow branch | DL-D3 repeated; DL-D5 repeated |
| Actor / role | REQ-ROSA; OPS-ARNEL |
| Status | Built (must pass) |

**Preconditions**
- FIX-DISPATCH-4; one RDR for 1.000 with the item returned to hold.

**Steps**
1. Submit the AR acceptance twice in one session → Expected: first signs; second blocked “already signed”.
2. Submit the same acceptance from two sessions → Expected: one succeeds; one blocked.
3. Receive the same return twice → Expected: second blocked; no double hold.
4. Inspect the same return twice → Expected: second blocked.
5. Check stock and in-transit → Expected: one acceptance, one return, one inspection posting.

**Success factor checks**
- [ ] SF-01 AR signed once; RF status single.
- [ ] SF-02 accepted/returned quantities not doubled.
- [ ] SF-03 balances reflect one posting per event.
- [ ] SF-04 in-transit clears once.
- [ ] SF-05 value changes once.
- [ ] SF-06 one history row per transition.
- [ ] SF-07 duplicate attempts audited as blocked.
- [ ] SF-08 no duplicate notification; no email.
- [ ] SF-09 no connector duplicate.
- [ ] SF-10 event keys refuse the second post.
- [ ] SF-11 no double stock deduction or double held quantity.
- [ ] SF-12 failed duplicate leaves the first event intact and no second movement.

---

### QA-DL-12 — Blocked audit survives rollback; notifications; transaction integrity

| Field | Value |
|---|---|
| BR-IDs | BR-GN-01, 03, 04, 05; BR-AC-04; BR-DL-06, 08 |
| Flow branch | Failed acceptance/return event |
| Actor / role | REQ-ROSA; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A dispatch with two lines. Force one line’s accepted + rejected to differ from in-transit.

**Steps**
1. Submit the acceptance with line 1 valid and line 2 mismatched → Expected: blocked; no AR signed; no line accepted; no RDR.
2. Check the audit → Expected: one blocked acceptance entry survives the rollback, with actor and reason.
3. Check stock, in-transit, and history → Expected: unchanged for both lines.
4. Submit a valid acceptance → Expected: succeeds; one AR signed; notifications to requester/approver.
5. Check notifications → Expected: in-system only; correct recipients; no email.
6. Force a return above in-transit → Expected: blocked; no hold increase; blocked audit exists.

**Success factor checks**
- [ ] SF-01 RF status unchanged by the failed event.
- [ ] SF-02 no partial accepted/rejected quantity.
- [ ] SF-03 no partial balance change.
- [ ] SF-04 in-transit unchanged on failure.
- [ ] SF-05 no partial value change.
- [ ] SF-06 no partial history row.
- [ ] SF-07 blocked audit survives the rollback; valid event audit exists.
- [ ] SF-08 valid event notifies the right users; no email.
- [ ] SF-09 no partial connector item.
- [ ] SF-10 no partial event key.
- [ ] SF-11 failed acceptance does not leave the AR signed or an RDR open.
- [ ] SF-12 the failure leaves no partial AR, acceptance movement, RDR, history, or notification.

---

## 4. Module exit criteria

- [ ] Every Built DL scenario passes.
- [ ] Connectors C and F have evidence.
- [ ] The AR identity/time and the no-second-deduction rule are proven.
- [ ] Pending Resolution, Replacement Approved, Cancelled quantity, and Fulfilled terminals are reached.
- [ ] C3, C10, C11, and C14 are referenced.
- [ ] All DL BR-IDs are covered in [TRACEABILITY.md](TRACEABILITY.md).
