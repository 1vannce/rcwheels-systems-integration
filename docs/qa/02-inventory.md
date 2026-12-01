# 02 — Inventory (IN)

**Scope:** stock events, reservations, dispatch posting, returns, sales deductions, stock counts, moving weighted average cost, reorder alerts, item records, and the Inventory side of connectors A/B/C/D/F.

**Read first:** [README.md](README.md) for actors, seed stock, fixtures, conventions, and success factors. [CONFLICTS.md](CONFLICTS.md) for C4 (reorder PR), C17 (supplier return), C19 (release reservation), and C20 (attachments).

**Stock model:** each item has one balance row per condition. **Available = usable − active reservations.** Reserved is derived from active reservations; in-transit is derived from dispatch lines. Only `inventory/services/stock.service.ts` changes balances.

---

## 1. Branch map

| ID | Branch / terminal | Outcomes | BR-IDs |
|---|---|---|---|
| IN-E1 | Accept supplier receipt | usable +q once; average cost updated | BR-IN-02, 05, 40 |
| IN-E2 | Reserve | reserved +q; ≤ available; incomplete blocked | BR-IN-01, 06, 11 |
| IN-E3 | Release reservation | reserved −q; active only; once | BR-IN-09 |
| IN-E4 | Dispatch | usable −q, reserved −q, in transit +q | BR-IN-04, 07, 08, 10 |
| IN-E5 | Requester accepts | in transit −q; no stock change | BR-IN-04, DL-06 |
| IN-E6 | Item returned | in transit −q, held +q; once | BR-IN-12, DL-08 |
| IN-E7 | Inspect usable | held −q, usable +q | BR-IN-12, DL-09 |
| IN-E8 | Inspect damaged | held −q, damaged +q | BR-IN-12, DL-09 |
| IN-E9 | Inspect uncertain | stays held; no posting | BR-IN-12, DL-09 |
| IN-E10 | Sales deduction | usable −q; available only | BR-IN-20, 22 |
| IN-E11 | Sales reversal | usable +q; linked; once | BR-IN-25 |
| IN-E12 | Approved adjustment | usable ±q; clears incomplete | BR-IN-32, 33 |
| IN-E13 | Return to supplier | usable −q; value reversed | BR-IN-40, 41, SR-12 |
| IN-S1 | Sale date in future? | yes blocked / no continue | BR-IN-23 |
| IN-S2 | Same sales line and item posted? | yes blocked / no continue | BR-IN-21 |
| IN-S3 | Quantity within available? | no blocked / yes post | BR-IN-22 |
| IN-S4 | Entered after sale date? | no done / yes flag incomplete | BR-IN-24 |
| IN-C1 | Count already pending? | yes blocked / no record | BR-IN-31 |
| IN-C2 | Manager decision | reject with reason / approve | BR-IN-32, 34 |
| IN-C3 | Counter same as approver? | yes blocked / no continue | BR-AC-06, IN-32 |
| IN-C4 | New quantity ≥ reserved? | no blocked / yes post | BR-IN-33 |
| IN-V1 | Event changes value? | receipt in / return out / dispatch or sale at average | BR-IN-40, 41 |
| IN-R1 | Available ≤ reorder point? | no nothing / yes alert | BR-IN-43 |
| IN-R2 | Already covered? | yes no PR / no reorder PR (planned) | BR-IN-44, PU-02 |
| IN-R3 | Reorder point changed? | crossing alert; audit old/new; zero means none | BR-IN-42, 43 |
| IN-T1 | Posted | one movement row; event key unique | BR-IN-02, 14 |
| IN-T2 | Blocked | no stock change; blocked audit | BR-GN-01, 04 |
| IN-T3 | Held / damaged | unavailable until inspected | BR-IN-12, 13 |
| IN-C-A | Connector A in | approved RF enters issue queue | BR-RQ-07 |
| IN-C-B | Connector B out | PR to Purchasing | BR-PU-01, 02 |
| IN-C-C | Connector C out | dispatch + AR to Delivery | BR-DL-03 |
| IN-C-D | Connector D in | flag only; no repost | BR-IN-05, SR-10 |
| IN-C-F | Connector F in | remaining/replacement need | BR-DL-11 |

---

## 2. Scenario index

| ID | Title | Category | Status |
|---|---|---|---|
| QA-IN-01 | Receipt posts usable once at PO price and sets average cost | Happy | Built (must pass) |
| QA-IN-02 | Reservation limited to available; incomplete balance blocks | Happy / Negative | Built (must pass) |
| QA-IN-03 | Reserved stock cannot go to another request or a sale | Negative | Built (must pass) |
| QA-IN-04 | Dispatch deducts once and keeps the unused reservation | Happy | Built (must pass) |
| QA-IN-05 | Release reservation once, active only | Alternate / Exception | Built (service-level, UI pending) |
| QA-IN-06 | Two users reserve the last unit | Concurrency | Built (must pass) |
| QA-IN-07 | Duplicate stock event refused | Idempotency | Built (service-level) |
| QA-IN-08 | Rejected supplier goods never enter the balances | Negative | Built (must pass) |
| QA-IN-09 | Return goes to Held, then inspected usable | Happy | Built (must pass) |
| QA-IN-10 | Return inspected damaged, then uncertain stays held | Alternate | Built (must pass) |
| QA-IN-11 | Sales deduction: Custodian, no future date, available only | Happy | Built (must pass) |
| QA-IN-12 | Duplicate sale and sale above available blocked | Negative / Boundary | Built (must pass) |
| QA-IN-13 | Late sale flags incomplete; approved count clears it | Exception | Built (must pass) |
| QA-IN-14 | Sales reversal is linked, once, at original cost | Alternate / Append-only | Built (must pass) |
| QA-IN-15 | Count recorded; only one pending per balance | Happy / Negative | Built (must pass) |
| QA-IN-16 | Count approved by another Manager; ≥ reserved; clears flag | Happy / Permission | Built (must pass) |
| QA-IN-17 | Count rejected with reason; no change; counter notified | Exception | Built (must pass) |
| QA-IN-18 | Adjustment below active reservations is blocked | Boundary / Negative | Built (must pass) |
| QA-IN-19 | Moving weighted average in, out, and at issue | Value | Built (must pass) |
| QA-IN-20 | Supplier return limited to receipt posted and available | Boundary | Built (service-level, UI pending) |
| QA-IN-21 | Reorder alert fires on crossing and does not repeat | Happy / Exception | Built (must pass) |
| QA-IN-22 | Reorder alert lists coverage and creates no PR | Negative / Handoff | Built (must pass) |
| QA-IN-23 | Reorder point change, zero point, and reorder PR | Alternate | Built + Planned |
| QA-IN-24 | Item code unique; new item opens three zero balances | Happy / Negative | Built (must pass) |
| QA-IN-25 | Thousandth boundaries and decimal limit | Boundary | Built (must pass) |
| QA-IN-26 | Only the stock service writes balances; role screens cannot | AC / GN | Built (must pass) |
| QA-IN-27 | Transaction integrity and append-only history | GN | Built (must pass) |

---

## 3. Scenarios

### QA-IN-01 — Receipt posts usable once at PO price and sets average cost

| Field | Value |
|---|---|
| BR-IDs | BR-IN-02, 05, 40; BR-GN-01, 03, 04 |
| Flow branch | IN-E1 receipt → usable; IN-V1 value in; connector D flag |
| Actor / role | CUST-LIZA / Inventory Custodian |
| Status | Built (must pass) |

**Preconditions**
- FIX-PO-10 exists: ITEM-PO-10 × 10.000 at 100.00, Placed. Usable 0.000; average cost 0.0000.

**Steps**
1. Receive 10.000 against the PO: accepted 10.000, rejected 0.000, DR `DR-QA-01`, invoice `INV-QA-01` → Expected: PO Closed; receipt line accepted 10.000.
2. Check ITEM-PO-10 balances → Expected: usable 10.000; damaged 0.000; hold 0.000.
3. Check average cost → Expected: 100.0000.
4. Check stock movements → Expected: one `supplier_receipt` movement, +10.000, unit cost 100.00, event key `supplier_receipt:<lineId>`.
5. Check notifications → Expected: purchasing notified of receipt/closure; no email.
6. Repeat the receipt against the same closed PO → Expected: blocked “Goods can only be received against a placed or partially received purchase order”.

**Success factor checks**
- [ ] SF-01 PO status moves to Closed after all 10.000 is accepted.
- [ ] SF-02 ordered 10.000, accepted 10.000, rejected 0.000, outstanding 0.000.
- [ ] SF-03 usable 10.000; damaged/hold 0.000; available 10.000.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 average cost 100.0000; inventory value 1,000.00.
- [ ] SF-06 receipt/PO status history is correct; no requisition history change.
- [ ] SF-07 audit entries exist for receipt and cleanup; no duplicate movement.
- [ ] SF-08 purchasing notification exists; no email.
- [ ] SF-09 connector D flags any waiting request only; it posts no second stock.
- [ ] SF-10 one `supplier_receipt` movement per receipt line; a second post is refused.
- [ ] SF-11 no damaged or hold quantity is created.
- [ ] SF-12 a failed receipt leaves no receipt header, line, or movement.

---

### QA-IN-02 — Reservation limited to available; incomplete balance blocks

| Field | Value |
|---|---|
| BR-IDs | BR-IN-01, 06, 11 |
| Flow branch | IN-E2 reserve; incomplete guard |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- TIRE-1956515 usable 14.000; no reservations. A second item LUG-M12 has an incomplete usable balance from a late sale (see QA-IN-13).

**Steps**
1. Reserve 14.000 of TIRE-1956515 for an approved RF → Expected: allowed; reserved 14.000; available 0.000.
2. Try to reserve 0.001 more → Expected: blocked “Only 0.000 available to reserve”.
3. Try to reserve any quantity from LUG-M12’s incomplete balance → Expected: blocked “flagged incomplete”.
4. Record and approve a count for LUG-M12 → Expected: flag cleared; reservation now allowed.

**Success factor checks**
- [ ] SF-01 RF status changes only as the reservation rules allow.
- [ ] SF-02 reserved 14.000; reservable 0.000 after the full reservation.
- [ ] SF-03 usable stays 14.000; available 0.000; damaged/hold unchanged.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 N/A — no value-changing event.
- [ ] SF-06 full reservation creates no status history if the status does not change.
- [ ] SF-07 allowed reserve and both blocked attempts are audited.
- [ ] SF-08 no notification for a blocked reserve beyond the audit; no email.
- [ ] SF-09 N/A — no connector.
- [ ] SF-10 `reserve:*` posts once per source reference.
- [ ] SF-11 the failed reserve does not add a reservation or change stock.
- [ ] SF-12 blocked attempts leave no reservation or movement.

---

### QA-IN-03 — Reserved stock cannot go to another request or a sale

| Field | Value |
|---|---|
| BR-IDs | BR-IN-07, 22; BR-AC-03 |
| Flow branch | IN-E2 reserve ownership; IN-E10 sales guard |
| Actor / role | CUST-LIZA; REQ-ROSA |
| Status | Built (must pass) |

**Preconditions**
- TIRE-1956515 usable 14.000; RF-A reserves 10.000; RF-B needs 10.000.

**Steps**
1. Open RF-B’s reserve form → Expected: available 4.000, not 14.000.
2. Try to reserve 10.000 for RF-B → Expected: blocked; only 4.000 available.
3. Try to dispatch RF-A’s reservation through RF-B → Expected: blocked; reservation belongs to RF-A’s line.
4. Record a sale of 5.000 → Expected: blocked; only 4.000 available, and reserved stock cannot be sold.
5. Record a sale of 4.000 → Expected: allowed; available 0.000; reservation stays 10.000.

**Success factor checks**
- [ ] SF-01 RF-A and RF-B statuses unchanged by the blocked attempts.
- [ ] SF-02 RF-A reserved 10.000; RF-B reserved 0.000.
- [ ] SF-03 usable 14.000 → 10.000 after the valid sale; reserved 10.000; available 0.000.
- [ ] SF-04 N/A — nothing dispatched.
- [ ] SF-05 valid sale uses current average cost.
- [ ] SF-06 no history row for blocked attempts.
- [ ] SF-07 blocked cross-reserve, cross-dispatch, and over-sale are audited.
- [ ] SF-08 no email.
- [ ] SF-09 N/A — no connector.
- [ ] SF-10 each valid event posts once.
- [ ] SF-11 RF-A’s reservation is not consumed or moved; reserved stock is not sold.
- [ ] SF-12 failed attempts leave no movement.

---

### QA-IN-04 — Dispatch deducts once and keeps the unused reservation

| Field | Value |
|---|---|
| BR-IDs | BR-IN-04, 07, 08, 10; BR-GN-01, 10 |
| Flow branch | IN-E4 dispatch |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- TIRE-1956515 usable 14.000. RF-A approved and reserved 10.000.

**Steps**
1. Prepare an AR for 6.000 → Expected: dispatch `prepared`; stock unchanged; reserved 10.000.
2. Dispatch → Expected: usable 8.000; reserved 4.000; in transit 6.000.
3. Try to dispatch the same dispatch again → Expected: blocked; event key already posted.
4. Prepare and dispatch the remaining 4.000 → Expected: usable 4.000; reserved 0.000; in transit 10.000.
5. Try to dispatch 0.001 more → Expected: blocked; no reservation left.

**Success factor checks**
- [ ] SF-01 RF moves For Delivery → Out for Delivery; no premature Delivered.
- [ ] SF-02 dispatched 10.000 total; accepted 0.000; outstanding 10.000.
- [ ] SF-03 usable 14.000 → 8.000 → 4.000; reserved 10.000 → 4.000 → 0.000; available unchanged by dispatch (4.000 at the end).
- [ ] SF-04 in transit 6.000 then 10.000.
- [ ] SF-05 dispatch uses the current average cost.
- [ ] SF-06 dispatch history rows exist for both dispatches.
- [ ] SF-07 dispatch and duplicate-block audits exist.
- [ ] SF-08 requester notified at dispatch; no email.
- [ ] SF-09 connector C queues the dispatch/AR; no extra movement.
- [ ] SF-10 `dispatch:<dispatchLineId>` posts once per line.
- [ ] SF-11 the remainder stays reserved after the first partial dispatch; no other request can use it.
- [ ] SF-12 a failed second dispatch leaves the first dispatch intact and no partial second movement.

---

### QA-IN-05 — Release reservation once, active only

| Field | Value |
|---|---|
| BR-IDs | BR-IN-09 |
| Flow branch | IN-E3 release |
| Actor / role | CUST-LIZA / service-level |
| Status | Built (service-level, UI pending) |

**Preconditions**
- An active reservation of 2.000 on TIRE-1956515. No UI action exists; use the service test or a controlled call.

**Steps**
1. Release the active reservation → Expected: reservation `released`; reserved 2.000 → 0.000; usable unchanged.
2. Release it again → Expected: blocked “Only an active reservation can be released”.
3. Try to release a consumed reservation → Expected: blocked.

**Success factor checks**
- [ ] SF-01 the owning RF status is unchanged by release.
- [ ] SF-02 reserved drops by the released quantity; no other line is touched.
- [ ] SF-03 usable unchanged; available rises by the released quantity.
- [ ] SF-04 N/A — no dispatch.
- [ ] SF-05 N/A — no value change.
- [ ] SF-06 release does not create a status change.
- [ ] SF-07 N/A — `releaseReservation` writes a movement but no application audit and has no caller; record as a service-level gap.
- [ ] SF-08 no email.
- [ ] SF-09 N/A — no connector.
- [ ] SF-10 `release:<reservationId>` posts once.
- [ ] SF-11 a consumed reservation cannot be released; no double release.
- [ ] SF-12 a failed release leaves the reservation active.

**Limit:** no screen or action calls `releaseReservation`; manual testing is blocked (C19).

---

### QA-IN-06 — Two users reserve the last unit

| Field | Value |
|---|---|
| BR-IDs | BR-IN-06, 10; BR-GN-01 |
| Flow branch | IN-E2 concurrent reserve; row lock in item order |
| Actor / role | CUST-LIZA in two sessions; APPR-MARITES |
| Status | Built (must pass) |

**Preconditions**
- TIRE-1956515 usable adjusted to 1.000; no reservations. Two approved RFs each need 1.000.

**Steps**
1. Open both reserve forms concurrently → Expected: both show available 1.000 before submit.
2. Submit both at the same time → Expected: exactly one succeeds; the other is blocked with the remaining availability.
3. Check balances → Expected: reserved 1.000; available 0.000; usable 1.000.
4. Check the losing RF → Expected: still Approved; no reservation; can be marked Awaiting Stock.
5. Repeat with two multi-line requests that lock items in different orders → Expected: no deadlock; one commits.

**Success factor checks**
- [ ] SF-01 only one RF moves forward.
- [ ] SF-02 one reservation of 1.000; no double reservation.
- [ ] SF-03 usable 1.000; reserved 1.000; available 0.000.
- [ ] SF-04 N/A — no dispatch.
- [ ] SF-05 N/A — no value change.
- [ ] SF-06 losing RF has no reservation history row.
- [ ] SF-07 winning and losing attempts are audited.
- [ ] SF-08 no duplicate notification; no email.
- [ ] SF-09 N/A — no connector.
- [ ] SF-10 one `reserve:*` event; the loser is refused.
- [ ] SF-11 the winner’s reservation is not overwritten; the loser gets no stock.
- [ ] SF-12 the losing transaction leaves no partial reservation or movement.

---

### QA-IN-07 — Duplicate stock event refused

| Field | Value |
|---|---|
| BR-IDs | BR-IN-02 |
| Flow branch | IN-T1 event key |
| Actor / role | Service-level / database check |
| Status | Built (service-level) |

**Preconditions**
- A posted supplier receipt line and a posted dispatch line are available.

**Steps**
1. Call `acceptSupplierReceipt` again for the posted receipt line → Expected: blocked “already posted”.
2. Call `dispatchStock` again for the posted dispatch line → Expected: blocked.
3. Call `acceptDispatchedItems` twice with the same source reference → Expected: first posts; second blocked.
4. Insert a duplicate `stock_movements.event_key` directly → Expected: unique constraint refuses.

**Success factor checks**
- [ ] SF-01 no record status changes on the duplicate attempt.
- [ ] SF-02 quantities are unchanged.
- [ ] SF-03 balances are unchanged after each duplicate.
- [ ] SF-04 in-transit is unchanged.
- [ ] SF-05 value is unchanged.
- [ ] SF-06 no duplicate history.
- [ ] SF-07 N/A at direct service level; blocked-action audit is proven through an action path in QA-RQ-11 and QA-DL-12.
- [ ] SF-08 no duplicate notification; no email.
- [ ] SF-09 no connector effect.
- [ ] SF-10 event key is unique for every stock event.
- [ ] SF-11 the original movement remains; it is not edited or deleted.
- [ ] SF-12 the duplicate transaction leaves no second movement.

---

### QA-IN-08 — Rejected supplier goods never enter the balances

| Field | Value |
|---|---|
| BR-IDs | BR-IN-13; BR-SR-05; BR-GN-01 |
| Flow branch | IN-E1 accepted only; SR-D2 |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A placed PO for 10.000 of ITEM-PO-10 at 100.00; usable 0.000.

**Steps**
1. Receive 10.000: accepted 6.000, rejected 4.000, note “4 damaged” → Expected: receipt saved; stock posts 6.000 only.
2. Check balances → Expected: usable 6.000; damaged 0.000; hold 0.000.
3. Check the receipt line → Expected: delivered 10.000, accepted 6.000, rejected 4.000; rejected stays on the line.
4. Check the SDR → Expected: one SDR Open for 4.000.
5. Check average cost → Expected: 100.0000 based on 6.000 accepted.

**Success factor checks**
- [ ] SF-01 PO becomes Partially Received (4.000 outstanding).
- [ ] SF-02 delivered 10.000, accepted 6.000, rejected 4.000, outstanding 4.000.
- [ ] SF-03 usable 6.000; damaged/hold 0.000; available 6.000.
- [ ] SF-04 N/A — no dispatch.
- [ ] SF-05 average 100.0000; value 600.00.
- [ ] SF-06 receipt and PO history/status are correct.
- [ ] SF-07 receipt and SDR audit entries exist.
- [ ] SF-08 purchasing notified of the SDR; no email.
- [ ] SF-09 connector D flags waiting requests only; no rejected stock is posted.
- [ ] SF-10 one receipt movement for the accepted quantity.
- [ ] SF-11 rejected goods are not in usable, damaged, or hold.
- [ ] SF-12 a failed receipt leaves no partial stock or receipt line.

---

### QA-IN-09 — Return goes to Held, then inspected usable

| Field | Value |
|---|---|
| BR-IDs | BR-IN-12; BR-DL-08, 09 |
| Flow branch | IN-E6 return → held; IN-E7 usable |
| Actor / role | REQ-ROSA; OPS-ARNEL; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- FIX-DISPATCH-4: 4.000 in transit on TIRE-1956515; usable 10.000.

**Steps**
1. REQ-ROSA accepts 2.000 and rejects 2.000 with problem “Wrong size” → Expected: RDR created; RF Pending Resolution; 2.000 still in transit.
2. OPS-ARNEL receives the return of 2.000 → Expected: in transit 0.000; hold 2.000.
3. CUST-LIZA inspects the return as usable → Expected: hold 0.000; usable 12.000.
4. Inspect the same line again → Expected: blocked; already inspected.

**Success factor checks**
- [ ] SF-01 RF Pending Resolution while the RDR is open.
- [ ] SF-02 accepted 2.000, returned 2.000, outstanding 2.000.
- [ ] SF-03 usable 10.000 → 10.000 → 12.000; hold 0 → 2.000 → 0; damaged 0.
- [ ] SF-04 in transit 4.000 → 2.000 → 0.000.
- [ ] SF-05 return inspection preserves value at the original average.
- [ ] SF-06 return and inspection history/status rows are correct.
- [ ] SF-07 return and inspection audits exist; duplicate inspection blocked.
- [ ] SF-08 custodian notified when return is received; no email.
- [ ] SF-09 no connector stock movement.
- [ ] SF-10 `return:<lineId>` and `return_inspection:<lineId>:usable` post once.
- [ ] SF-11 the return does not exceed in-transit; no second inspection post.
- [ ] SF-12 a failed return/inspection leaves hold and in-transit unchanged.

---

### QA-IN-10 — Return inspected damaged, then uncertain stays held

| Field | Value |
|---|---|
| BR-IDs | BR-IN-12; BR-DL-09 |
| Flow branch | IN-E8 damaged; IN-E9 uncertain |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- 4.000 in transit, rejected, and received into hold in two return lines of 2.000 each.

**Steps**
1. Inspect return line 1 as damaged → Expected: hold 4.000 → 2.000; damaged 2.000.
2. Inspect return line 2 as uncertain → Expected: hold stays 2.000; no movement.
3. Reinspect the uncertain line as usable → Expected: hold 0.000; usable +2.000.
4. Try to inspect a damaged line again → Expected: blocked; already inspected.

**Success factor checks**
- [ ] SF-01 RF remains Pending Resolution until the RDR is resolved.
- [ ] SF-02 returned 4.000 total; accepted unaffected.
- [ ] SF-03 usable +2.000 only at reinspection; damaged 2.000; hold 0.000 at the end.
- [ ] SF-04 in transit 0.000 after both returns.
- [ ] SF-05 value stays at the original average for each line.
- [ ] SF-06 inspection updates the return line condition once per result.
- [ ] SF-07 each inspection audit exists; blocked repeat audited.
- [ ] SF-08 no email.
- [ ] SF-09 no connector effect.
- [ ] SF-10 uncertain posts no movement; usable/damaged post once.
- [ ] SF-11 uncertain stock remains unavailable until reinspected.
- [ ] SF-12 a failed inspection leaves hold unchanged.

---

### QA-IN-11 — Sales deduction: Custodian, no future date, available only

| Field | Value |
|---|---|
| BR-IDs | BR-IN-20, 22, 23; BR-GN-03 |
| Flow branch | IN-S1 date; IN-S3 available; IN-E10 post |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- LUG-M12 usable 96.000; no reservations; Manila today is known.

**Steps**
1. Record a sale of 5.000, ref `SR-1001`, sale date today → Expected: posted; usable 91.000.
2. Record a sale with sale date tomorrow → Expected: blocked “cannot be in the future”.
3. Record a sale of 92.000 → Expected: blocked; only 91.000 available (or the current available).
4. Sign in as PUR-CARLA and try to open the sales screen → Expected: forbidden; blocked audit.
5. Check the movement → Expected: one `sales_deduction`, −5.000, unit cost = current average, event key `sales:SR-1001:<itemId>`.

**Success factor checks**
- [ ] SF-01 no RF status involved; sale is an inventory event.
- [ ] SF-02 sold 5.000; no requisition quantity changes.
- [ ] SF-03 usable 96.000 → 91.000; reserved 0; damaged/hold unchanged.
- [ ] SF-04 N/A — no dispatch.
- [ ] SF-05 sale uses the current average cost.
- [ ] SF-06 N/A — no requisition status change.
- [ ] SF-07 sale audit and blocked future-date/over-sale audits exist.
- [ ] SF-08 manager/custodian notification only for a late entry; no email here.
- [ ] SF-09 N/A — no connector.
- [ ] SF-10 `sales:SR-1001:<itemId>` is unique.
- [ ] SF-11 future or over-available sales do not change stock.
- [ ] SF-12 failed sales leave no movement.

---

### QA-IN-12 — Duplicate sale and sale above available blocked

| Field | Value |
|---|---|
| BR-IDs | BR-IN-21, 22, 07 |
| Flow branch | IN-S2 duplicate; IN-S3 available |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- LUG-M12 usable 96.000; one posted sale `SR-2001` of 5.000. TIRE-1956515 has 10.000 reserved, usable 14.000, available 4.000.

**Steps**
1. Post the same `SR-2001` and item again → Expected: blocked “already posted”.
2. Post `SR-2002` for 92.000 of LUG-M12 → Expected: blocked; 91.000 available.
3. Post `SR-2003` for 5.000 of TIRE-1956515 → Expected: blocked; only 4.000 available, reserved stock is protected.
4. Post `SR-2004` for 4.000 of TIRE-1956515 → Expected: allowed; available 0.000; reserved 10.000 unchanged.

**Success factor checks**
- [ ] SF-01 no status changes.
- [ ] SF-02 sale quantities do not alter line quantities.
- [ ] SF-03 LUG usable 91.000; TIRE usable 14.000 → 10.000; reserved 10.000.
- [ ] SF-04 N/A — no dispatch.
- [ ] SF-05 valid sale at current average.
- [ ] SF-06 N/A.
- [ ] SF-07 duplicate and over-sale blocks audited.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 duplicate ref is refused before insert.
- [ ] SF-11 reserved stock is not sold; failed sales leave stock unchanged.
- [ ] SF-12 blocked attempts leave no movement.

---

### QA-IN-13 — Late sale flags incomplete; approved count clears it

| Field | Value |
|---|---|
| BR-IDs | BR-IN-24, 11, 33; BR-GN-04 |
| Flow branch | IN-S4 late → flag; IN-E2 block; IN-C2 approve → clear |
| Actor / role | CUST-LIZA; MGR-NESTOR |
| Status | Built (must pass) |

**Preconditions**
- LUG-M12 usable 96.000; sale date yesterday; entry today.

**Steps**
1. Record sale 5.000, ref `SR-3001`, sale date yesterday → Expected: posted; usable 91.000; usable balance `is_incomplete = true`.
2. Check notifications → Expected: Inventory Manager and Custodians notified “late sales entry”.
3. Try to reserve LUG-M12 for an approved RF → Expected: blocked; incomplete balance needs verification.
4. CUST-LIZA records a count of 91.000 with reason “Late sale verified” → Expected: adjustment Pending; stock unchanged; Manager notified.
5. MGR-NESTOR approves the count → Expected: delta 0.000; flag cleared; stock stays 91.000.
6. Reserve the item again → Expected: allowed.

**Success factor checks**
- [ ] SF-01 no RF status change until reservation.
- [ ] SF-02 sale 5.000; no RF quantity change.
- [ ] SF-03 usable 96.000 → 91.000; flag true → false; reserved unchanged.
- [ ] SF-04 N/A — no dispatch.
- [ ] SF-05 sale at current average; count has no value effect.
- [ ] SF-06 adjustment history/status is correct.
- [ ] SF-07 sale, flag, count, and approve audits exist.
- [ ] SF-08 manager/custodian late-entry notification exists; no email.
- [ ] SF-09 N/A.
- [ ] SF-10 sale event posts once; count posts once.
- [ ] SF-11 reservation blocked while incomplete; no stock change by the count.
- [ ] SF-12 failed count leaves the flag and stock unchanged.

---

### QA-IN-14 — Sales reversal is linked, once, at original cost

| Field | Value |
|---|---|
| BR-IDs | BR-IN-25, 14; BR-GN-02 |
| Flow branch | IN-E11 reversal |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A posted sale of 5.000 at average cost 100.0000, ref `SR-4001`; usable 91.000.

**Steps**
1. Reverse `SR-4001` with reason “Wrong item” → Expected: new `sales_reversal` movement +5.000, linked to the original, unit cost 100.0000; usable 96.000.
2. Check the original movement → Expected: unchanged; still −5.000.
3. Reverse the same deduction again → Expected: blocked “already reversed”.
4. Try to reverse a non-sale movement → Expected: blocked “Only a sales deduction can be reversed”.
5. Re-post the same sales ref → Expected: blocked; the original event key still exists.

**Success factor checks**
- [ ] SF-01 no status change.
- [ ] SF-02 sale/reversal quantities offset; no RF change.
- [ ] SF-03 usable 91.000 → 96.000; reserved unchanged.
- [ ] SF-04 N/A.
- [ ] SF-05 reversal uses the original unit cost.
- [ ] SF-06 N/A.
- [ ] SF-07 both movements and blocked repeats are audited.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 `sales_reversal:<movementId>` posts once.
- [ ] SF-11 the original row is not edited or deleted; only one reversal exists.
- [ ] SF-12 failed reversal leaves stock unchanged.

---

### QA-IN-15 — Count recorded; only one pending per balance

| Field | Value |
|---|---|
| BR-IDs | BR-IN-30, 31; BR-GN-03 |
| Flow branch | IN-C1 pending guard |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- WEIGHT-10G usable 250.000; no pending adjustment.

**Steps**
1. Record a count of 248.000 with reason “Physical count” → Expected: adjustment Pending; recorded quantity captured as 250.000; stock unchanged; Manager notified.
2. Record a second count for the same balance → Expected: blocked “already waiting for approval”.
3. Record a count for a different condition (damaged) → Expected: allowed; separate balance.

**Success factor checks**
- [ ] SF-01 adjustment status Pending; no stock change.
- [ ] SF-02 counted 248.000, recorded 250.000, delta −2.000 not yet posted.
- [ ] SF-03 usable stays 250.000; damaged/hold unchanged.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change until approval.
- [ ] SF-06 adjustment has countedBy, countedAt, reason.
- [ ] SF-07 count audit exists; second attempt audited as blocked.
- [ ] SF-08 manager notified; no email.
- [ ] SF-09 N/A.
- [ ] SF-10 one pending adjustment per balance; count posts nothing yet.
- [ ] SF-11 the second count does not replace the first.
- [ ] SF-12 blocked second count leaves no adjustment row.

---

### QA-IN-16 — Count approved by another Manager; ≥ reserved; clears flag

| Field | Value |
|---|---|
| BR-IDs | BR-IN-32, 33; BR-AC-06; BR-GN-04 |
| Flow branch | IN-C2 approve; IN-C3 self; IN-C4 reserved |
| Actor / role | CUST-LIZA; MGR-NESTOR |
| Status | Built (must pass) |

**Preconditions**
- Pending count on WEIGHT-10G from 250.000 to 248.000; no reservations; balance incomplete from a late sale.

**Steps**
1. CUST-LIZA tries to approve the count → Expected: forbidden; only Manager role.
2. MGR-NESTOR approves → Expected: stock 248.000; delta −2.000; flag cleared; counter notified.
3. Approve the same adjustment again → Expected: blocked; only pending can be approved.
4. Pending count on TIRE-1956515 from 14.000 to 3.000 while 4.000 is reserved → approve → Expected: blocked; new quantity below reserved.
5. Check the failed adjustment → Expected: still Pending; stock unchanged.

**Success factor checks**
- [ ] SF-01 adjustment Pending → Approved only once.
- [ ] SF-02 counted/recorded quantities produce the correct delta.
- [ ] SF-03 usable 250.000 → 248.000; reserved 0; flag false.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change from count.
- [ ] SF-06 adjustment records approver, approvedAt.
- [ ] SF-07 approve audit exists; blocked role/repeat/below-reserved audited.
- [ ] SF-08 counter notified; no email.
- [ ] SF-09 N/A.
- [ ] SF-10 `adjustment:<id>` posts once.
- [ ] SF-11 stock never falls below active reservations; failed approval does not change stock.
- [ ] SF-12 failed approval leaves adjustment Pending and stock unchanged.

**Note:** one role per user makes literal self-approval impossible; the self-check is defense-in-depth.

---

### QA-IN-17 — Count rejected with reason; no change; counter notified

| Field | Value |
|---|---|
| BR-IDs | BR-IN-34; BR-GN-04 |
| Flow branch | IN-C2 reject |
| Actor / role | MGR-NESTOR; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- Pending count on VALVE-TR413 from 120.000 to 118.000.

**Steps**
1. MGR-NESTOR rejects with reason “Recount required” → Expected: adjustment Rejected; stock 120.000; counter notified.
2. Reject the same adjustment again → Expected: blocked; not pending.
3. Check the counter’s notifications → Expected: rejection notice with reason.
4. Check the audit → Expected: reject audit with reason.

**Success factor checks**
- [ ] SF-01 adjustment Rejected; no stock movement.
- [ ] SF-02 counted 118.000, recorded 120.000, no delta posted.
- [ ] SF-03 usable stays 120.000; other balances unchanged.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 adjustment stores the reviewer and rejection reason.
- [ ] SF-07 reject audit exists; repeat blocked.
- [ ] SF-08 counter notified; no email.
- [ ] SF-09 N/A.
- [ ] SF-10 no event key because no stock event posted.
- [ ] SF-11 stock is unchanged by rejection.
- [ ] SF-12 failed reject leaves adjustment Pending.

---

### QA-IN-18 — Adjustment below active reservations is blocked

| Field | Value |
|---|---|
| BR-IDs | BR-IN-33 |
| Flow branch | IN-C4 |
| Actor / role | CUST-LIZA; MGR-NESTOR |
| Status | Built (must pass) |

**Preconditions**
- TIRE-1956515 usable 14.000; 4.000 reserved.
- Pending count from 14.000 to 1.000.

**Steps**
1. MGR-NESTOR approves the count → Expected: blocked; the balance would fall below 4.000 reserved.
2. Check stock and adjustment → Expected: usable 14.000; reserved 4.000; adjustment Pending.
3. Change the count to 4.000 and approve → Expected: allowed; usable 4.000; reserved 4.000; available 0.000.

**Success factor checks**
- [ ] SF-01 adjustment remains Pending after the failed approval.
- [ ] SF-02 counted 1.000, recorded 14.000, delta not posted.
- [ ] SF-03 usable 14.000; reserved 4.000 after the block; then 4.000/4.000.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 no approval history on the failed attempt.
- [ ] SF-07 blocked approval audited.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 `adjustment:<id>` posts once when valid.
- [ ] SF-11 no active reservation is invalidated.
- [ ] SF-12 failed approval leaves no movement.

---

### QA-IN-19 — Moving weighted average in, out, and at issue

| Field | Value |
|---|---|
| BR-IDs | BR-IN-40, 41 |
| Flow branch | IN-V1 value; IN-E1, E13, E4, E10 |
| Actor / role | CUST-LIZA / service-level for supplier return |
| Status | Built (must pass; supplier return service-level) |

**Preconditions**
- Item `QA-AVG` with 0.000 stock and two placed POs: 10.000 at 100.00 and 10.000 at 120.00.

**Steps**
1. Receive the first 10.000 at 100.00 → Expected: average 100.0000; value 1,000.00.
2. Receive the second 10.000 at 120.00 → Expected: average 110.0000; value 2,200.00; usable 20.000.
3. Return 10.000 from the first receipt to the supplier → Expected: usable 10.000; value 1,200.00; average 120.0000.
4. Dispatch 1.000 → Expected: movement unit cost 120.0000; remaining value 1,080.00; average stays 120.0000.
5. Record a sale of 1.000 → Expected: unit cost 120.0000; remaining value 960.00; average 120.0000.

**Success factor checks**
- [ ] SF-01 no status issues; PO statuses reflect receipt and return.
- [ ] SF-02 received/returned/dispatched/sold quantities are correct.
- [ ] SF-03 usable 20.000 → 10.000 → 9.000 → 8.000; damaged/hold 0.
- [ ] SF-04 in transit 1.000 after dispatch.
- [ ] SF-05 average 100 → 110 → 120; value matches the stated totals.
- [ ] SF-06 receipt/return history is correct.
- [ ] SF-07 receipt, return, dispatch, and sale audits exist.
- [ ] SF-08 no email.
- [ ] SF-09 no connector stock movement.
- [ ] SF-10 each movement has a unique event key.
- [ ] SF-11 supplier return does not exceed the receipt posted or available stock.
- [ ] SF-12 a failed return leaves stock and value unchanged.

---

### QA-IN-20 — Supplier return limited to receipt posted and available

| Field | Value |
|---|---|
| BR-IDs | BR-IN-41, 40; BR-SR-12 |
| Flow branch | IN-E13 |
| Actor / role | CUST-LIZA / service-level |
| Status | Built (service-level, UI pending) |

**Preconditions**
- 10.000 received at 100.00; 2.000 already returned; usable 8.000; 3.000 reserved by another request; available 5.000.

**Steps**
1. Return 9.000 from the receipt line → Expected: blocked; only 8.000 returnable.
2. Return 6.000 → Expected: blocked; only 5.000 available.
3. Return 5.000 → Expected: allowed; usable 3.000; available 0.000; value reduced by 5 × 100.00.
4. Return 1.000 more from a different receipt line that never posted → Expected: blocked “has not posted stock”.

**Success factor checks**
- [ ] SF-01 no status change.
- [ ] SF-02 returned 7.000 total; no RF quantity change.
- [ ] SF-03 usable 8.000 → 3.000; reserved 3.000; available 0.000.
- [ ] SF-04 N/A.
- [ ] SF-05 value and average reduced at the receipt cost.
- [ ] SF-06 N/A.
- [ ] SF-07 N/A — `returnToSupplier` writes a movement but no application audit and has no caller; record as a service-level gap.
- [ ] SF-08 no email.
- [ ] SF-09 no connector effect.
- [ ] SF-10 `supplier_return:<sourceRef>` posts once.
- [ ] SF-11 return does not exceed receipt posted or available; reserved stock is protected.
- [ ] SF-12 failed return leaves stock and value unchanged.

**Limit:** no screen or action calls `returnToSupplier`; manual testing is blocked (C17).

---

### QA-IN-21 — Reorder alert fires on crossing and does not repeat

| Field | Value |
|---|---|
| BR-IDs | BR-IN-43; BR-GN-04 |
| Flow branch | IN-R1 crossing |
| Actor / role | CUST-LIZA; MGR-NESTOR |
| Status | Built (must pass) |

**Preconditions**
- TIRE-1757013 usable 8.000; seeded reservation 2.000; available 6.000; reorder point 8.000; no reorder alert yet.

**Steps**
1. Reserve 1.000 for an approved RF → Expected: available 5.000 ≤ 8.000; alert fires; custodian and manager notified.
2. Reserve another 1.000 → Expected: available 4.000; no second alert while the first is unresolved.
3. Approve an adjustment raising usable by 5.000 → Expected: available 9.000 > 8.000; alert considered cleared.
4. Reserve 2.000 → Expected: available 7.000 ≤ 8.000; alert fires again.
5. Set the reorder point to 0.000 → Expected: no new alert; zero means none.

**Success factor checks**
- [ ] SF-01 no RF status change from the alert.
- [ ] SF-02 reserve quantities are correct.
- [ ] SF-03 usable 8.000 → 13.000; available 6 → 5 → 4 → 9 → 7.
- [ ] SF-04 N/A.
- [ ] SF-05 N/A.
- [ ] SF-06 reorder point change is audited with old/new.
- [ ] SF-07 alert audit exists; no duplicate alert audit while unresolved.
- [ ] SF-08 custodian and manager notified; no email.
- [ ] SF-09 N/A.
- [ ] SF-10 no stock event beyond the reserves and adjustment.
- [ ] SF-11 alert does not create a PR or authorize spending.
- [ ] SF-12 failed reserve does not fire an alert.

---

### QA-IN-22 — Reorder alert lists coverage and creates no PR

| Field | Value |
|---|---|
| BR-IDs | BR-IN-44, 43; BR-PU-03; BR-GN-04 |
| Flow branch | IN-R2 coverage; connector B not fired |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- TIRE-1757013 has an open placed PO for 4.000 (complete QA-RQ-08 through placement).
- Usable raised to 18.000; reserved 8.000; available 10.000; reorder point 8.000.

**Steps**
1. Reserve 3.000 on a new approved RF → Expected: available 7.000 ≤ 8.000; alert fires.
2. Read the alert message → Expected: lists the open PO 4.000 outstanding and any open PR quantity; says to check coverage.
3. Check Purchasing → Expected: no new PR is created by the alert.
4. Check stock → Expected: only the reservation changed.

**Success factor checks**
- [ ] SF-01 no RF status change from the alert.
- [ ] SF-02 reservation 3.000; no PR quantity.
- [ ] SF-03 usable 18.000; reserved 11.000; available 7.000.
- [ ] SF-04 N/A.
- [ ] SF-05 N/A.
- [ ] SF-06 reorder point unchanged.
- [ ] SF-07 alert audit includes coverage IDs/quantities.
- [ ] SF-08 custodian and manager notified; no email.
- [ ] SF-09 connector B is not fired; no stock movement from the alert.
- [ ] SF-10 no new stock event.
- [ ] SF-11 no PR is created; the reorder point is not an order quantity.
- [ ] SF-12 a failed reserve does not create coverage or alert rows.

---

### QA-IN-23 — Reorder point change, zero point, and reorder PR

| Field | Value |
|---|---|
| BR-IDs | BR-IN-42, 43, 44; BR-PU-02 |
| Flow branch | IN-R3 point change; IN-R2 no-covered branch |
| Actor / role | MGR-NESTOR; CUST-LIZA |
| Status | Built (must pass) for point change/alert; Planned (pending) for reorder PR |

**Preconditions**
- TIRE-1956515 usable 14.000; available 14.000; reorder point 8.000; no alert.

**Steps**
1. MGR-NESTOR raises the reorder point to 20.000 → Expected: available 14.000 ≤ 20.000; alert fires; audit from 8.000 to 20.000.
2. Lower the point to 0.000 → Expected: no alert; zero means none.
3. Raise the point to 20.000 again and confirm → Expected: one alert, not a loop.
4. CUST-LIZA reviews coverage and tries to create a reorder PR → Expected per proposal: enter the extra quantity and create a PR; current code: no path.

**Success factor checks**
- [ ] SF-01 no RF status change.
- [ ] SF-02 no quantity changes from a point change.
- [ ] SF-03 stock unchanged; available 14.000.
- [ ] SF-04 N/A.
- [ ] SF-05 N/A.
- [ ] SF-06 point changes are audited with old/new.
- [ ] SF-07 alert audit exists; no duplicate loop.
- [ ] SF-08 custodian and manager notified; no email.
- [ ] SF-09 no connector B item is created by the point change.
- [ ] SF-10 no stock event from a point change.
- [ ] SF-11 point change does not authorize spending.
- [ ] SF-12 a failed point change leaves the old value.

**Planned:** reorder PR (BR-IN-44, BR-PU-02) has no code; record it and do not count the missing PR as a Built failure (C4).

---

### QA-IN-24 — Item code unique; new item opens three zero balances

| Field | Value |
|---|---|
| BR-IDs | BR-IN-45 |
| Flow branch | Item record creation |
| Actor / role | CUST-LIZA or MGR-NESTOR |
| Status | Built (must pass) |

**Preconditions**
- Fresh seed; no item `QA-ITEM-01`.

**Steps**
1. Create item `QA-ITEM-01` with name, specification, unit `pc`, reorder point 0.000 → Expected: item created.
2. Check balances → Expected: usable, damaged, hold each 0.000.
3. Create another item with the same code → Expected: blocked “already in use”.
4. Check the item list → Expected: one item; no duplicate.

**Success factor checks**
- [ ] SF-01 item exists with the correct fields.
- [ ] SF-02 three balance rows at zero; no quantity.
- [ ] SF-03 no stock movement on creation.
- [ ] SF-04 N/A.
- [ ] SF-05 average cost starts 0.0000.
- [ ] SF-06 N/A.
- [ ] SF-07 item.create audit exists; duplicate blocked.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 no event key because no stock event.
- [ ] SF-11 duplicate code is not stored.
- [ ] SF-12 failed create leaves no item or balance rows.

---

### QA-IN-25 — Thousandth boundaries and decimal limit

| Field | Value |
|---|---|
| BR-IDs | BR-IN-03; BR-RQ-02 |
| Flow branch | Quantity validation |
| Actor / role | CUST-LIZA; REQ-ROSA |
| Status | Built (must pass) |

**Preconditions**
- VALVE-TR413 available 120.000.

**Steps**
1. Reserve 0.001 → Expected: allowed; available 119.999.
2. Record a sale of 0.001 → Expected: allowed; usable decreases by 0.001.
3. Enter 0.0005 → Expected: blocked; more than 3 decimals.
4. Enter `-1` → Expected: blocked; quantity must be above zero.
5. Enter 0 → Expected: blocked.
6. Enter 99999999999.999 (max integer digits) → Expected: accepted only if within numeric(14,3); otherwise blocked with a clear message.
7. Check all displayed totals → Expected: no floating-point artifact; 3 decimals.

**Success factor checks**
- [ ] SF-01 no status errors.
- [ ] SF-02 quantities are stored as thousandths.
- [ ] SF-03 balance arithmetic is exact to 0.001.
- [ ] SF-04 N/A.
- [ ] SF-05 value arithmetic uses thousandths.
- [ ] SF-06 N/A.
- [ ] SF-07 invalid quantities do not create audit as business events.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 valid 0.001 events post once.
- [ ] SF-11 no rounding drift or negative stock.
- [ ] SF-12 invalid input leaves no movement.

---

### QA-IN-26 — Only the stock service writes balances; role screens cannot

| Field | Value |
|---|---|
| BR-IDs | BR-IN-01; BR-AC-02, 03 |
| Flow branch | Layer and role guard |
| Actor / role | CUST-LIZA; MGR-NESTOR; PUR-CARLA; ADMIN-GRACE |
| Status | Built (must pass) |

**Preconditions**
- Code checkout at the baseline; at least one stock movement exists.

**Steps**
1. Search the code for balance writers → Expected: only `inventory/services/stock.service.ts` (through `stock.repository`) and `src/db/seed.ts` write `stock_balances.quantity_on_hand`.
2. Open the item list as CUST-LIZA → Expected: no editable balance field.
3. Open item list as MGR-NESTOR → Expected: reorder point editable; balance not editable.
4. Open inventory screens as PUR-CARLA → Expected: forbidden; blocked audit.
5. Open an inventory screen as ADMIN-GRACE → Expected: screen may open; no stock-edit action.
6. Check every movement → Expected: each balance change has a matching movement.

**Success factor checks**
- [ ] SF-01 no screen changes a balance directly.
- [ ] SF-02 quantities match movement sums.
- [ ] SF-03 balances equal opening + movements.
- [ ] SF-04 N/A.
- [ ] SF-05 value changes have matching movements.
- [ ] SF-06 N/A.
- [ ] SF-07 blocked role access is audited.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 each movement has a unique key.
- [ ] SF-11 no back-door edit route or action exists.
- [ ] SF-12 N/A — static/DB check.

**Known exception:** the seed writes opening balances and the sample reservation directly. Record it; do not fail the scenario for the seed.

---

### QA-IN-27 — Transaction integrity and append-only history

| Field | Value |
|---|---|
| BR-IDs | BR-GN-01, 02, 03; BR-IN-14 |
| Flow branch | One transaction per event; append-only |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- An RF with two lines: line A has 1.000 available; line B needs 100.000 but has 0.000 available.

**Steps**
1. Reserve both lines in one submit → Expected: blocked; no reservation is written for either line.
2. Check line A → Expected: reserved 0.000; no movement.
3. Post a receipt and force a second line to fail (delivered above balance) → Expected: no receipt header, no first-line movement.
4. Reverse a sale → Expected: a new linked movement exists; the original row is unchanged.
5. Try to update or delete a status history row or movement → Expected: no application path; direct SQL is outside the app.

**Success factor checks**
- [ ] SF-01 no status changes on the failed event.
- [ ] SF-02 no partial line quantity.
- [ ] SF-03 no partial balance change.
- [ ] SF-04 no partial in-transit.
- [ ] SF-05 no partial value change.
- [ ] SF-06 no partial history row.
- [ ] SF-07 the blocked event is audited outside the rollback.
- [ ] SF-08 no partial notification; no email.
- [ ] SF-09 no partial connector queue item.
- [ ] SF-10 no partial event key.
- [ ] SF-11 original rows are never updated or deleted.
- [ ] SF-12 failed events leave no partial record, movement, history, audit (inside the event), or notification.

---

## 4. Module exit criteria

- [ ] Every Built IN scenario passes; service-level checks are recorded with their method.
- [ ] Every stock event has a duplicate/idempotency check.
- [ ] Every connector in or out of Inventory has evidence.
- [ ] Planned supplier-return/release/reorder-PR paths are recorded, not failed.
- [ ] C4, C17, C19, and C20 are referenced.
- [ ] All IN BR-IDs are covered in [TRACEABILITY.md](TRACEABILITY.md).
