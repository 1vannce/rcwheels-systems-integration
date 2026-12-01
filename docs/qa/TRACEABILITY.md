# Traceability

Maps every business rule, branch, connector, and known gap to a QA scenario. A rule is covered only when a scenario exercises it or this file records why it cannot be exercised.

**Baseline:** `b18e8e2` plus the 2026-12-02 Connector G working tree. **Scope:** 103 BR IDs, 4 module files, 76 scenarios.

---

## 1. Summary

| Area | BR IDs | Built | Partial / service-level | Planned / not built |
|---|---:|---:|---:|---:|
| AC | 9 | 7 | 1 (AC-02) | 1 (AC-08) |
| RQ | 16 | 14 | 1 (RQ-10) | 1 (RQ-13) |
| IN | 31 | 28 | 3 (IN-09, IN-41, IN-44) | 0 |
| PU | 14 | 12 | 2 (PU-02, PU-04) | 0 |
| SR | 12 | 8 | 3 (SR-07, SR-08, SR-12) | 1 (SR-11) |
| DL | 13 | 13 | 0 | 0 |
| GN | 8 | 6 | 1 (GN-06) | 1 (GN-07) |
| **Total** | **103** | **88** | **11** | **4** |

Counts are per rule, not per code path. “Service-level” means the rule is enforced in a service but has no screen/action; “partial” means part of the rule is built and part is planned. Service-level rules are counted in the middle column because they are not fully testable through the UI. See [CONFLICTS.md](CONFLICTS.md) for the matching conflicts.

---

## 2. Access and accounts (AC)

| BR-ID | Rule (short) | Status | Scenario / reason |
|---|---|---|---|
| BR-AC-01 | Individual account, one role | Built | QA-RQ-09 |
| BR-AC-02 | Eight roles; each sees only its own screens | Partial | QA-RQ-09, QA-PU-08, QA-DL-10, QA-IN-26; admin sees all screens (C11) |
| BR-AC-03 | Server checks role on every action | Built | QA-RQ-09, QA-IN-03, QA-DL-10, QA-DL-12 |
| BR-AC-04 | Refused action/screen audited | Built | QA-RQ-09, QA-DL-12 |
| BR-AC-05 | Mechanics own accounts and sign own ARs | Built | QA-RQ-05, QA-DL-02, QA-DL-10 |
| BR-AC-06 | No self-approval of RF, PO, or count | Built | QA-RQ-09, QA-PU-07, QA-IN-16; role separation makes literal self-approval unreachable, explicit checks are defense-in-depth |
| BR-AC-07 | Assigned approver routing | Built | QA-RQ-09, QA-RQ-01 |
| BR-AC-08 | Admin creates/deactivates accounts | Planned | QA-RQ-12; no screen/service |
| BR-AC-09 | Supabase Auth owns credentials | Built | QA-RQ-09, README preflight |

---

## 3. Requisition (RQ)

| BR-ID | Rule (short) | Status | Scenario / reason |
|---|---|---|---|
| BR-RQ-01 | Authorized create; on-behalf keeps both identities | Built | QA-RQ-01, QA-RQ-05 |
| BR-RQ-02 | At least one line; item, qty > 0, 3dp; purpose | Built | QA-RQ-01, QA-RQ-06 |
| BR-RQ-03 | Urgent moves up; never skips steps | Built | QA-RQ-04 |
| BR-RQ-04 | Pending Approval to assigned approver | Built | QA-RQ-01, QA-RQ-04, QA-RQ-09 |
| BR-RQ-05 | Approve/reject reason; partial approval | Built | QA-RQ-01, QA-RQ-02, QA-RQ-03, QA-RQ-09 |
| BR-RQ-06 | Rejected can be corrected/resubmitted; history stays | Built | QA-RQ-03, QA-RQ-11 |
| BR-RQ-07 | Approved RF enters Inventory queue; no reserve | Built | QA-RQ-01, QA-RQ-07, QA-RQ-08 |
| BR-RQ-08 | Line quantities tracked; header summarizes | Built | QA-RQ-01, QA-RQ-02, QA-RQ-08 |
| BR-RQ-09 | Unissued need formula | Built | QA-RQ-01, QA-RQ-02, QA-RQ-08 |
| BR-RQ-10 | Manager sets For Delivery; approver marks Fulfilled | Partial | QA-RQ-01 (Fulfilled); QA-RQ-10 (manager gate Planned; C2) |
| BR-RQ-11 | Fulfilled only when all accepted/cancelled | Built | QA-RQ-01, QA-DL-08, QA-DL-09 |
| BR-RQ-12 | Receipt alone never fulfills | Built | QA-RQ-08, QA-SR-09 |
| BR-RQ-13 | Approver cancels remaining balance | Accepted limit (not built) | QA-RQ-10; no header action; PR-side closure is QA-PU-11 (C3/C9) |
| BR-RQ-14 | Delivery rejection → Pending Resolution, not Rejected | Built | QA-RQ-01, QA-DL-04 |
| BR-RQ-15 | Status history who/when/from/to/reason | Built | QA-RQ-12 |
| BR-RQ-16 | RF approval does not approve purchase | Built | QA-RQ-07 |

---

## 4. Inventory (IN)

| BR-ID | Rule (short) | Status | Scenario / reason |
|---|---|---|---|
| BR-IN-01 | Only stock.service changes balances | Built | QA-IN-26; seed is a documented exception |
| BR-IN-02 | Unique event key; second post refused | Built | QA-IN-01, 07, 12, QA-SR-04, QA-DL-11 |
| BR-IN-03 | Whole thousandths, 3dp, no float | Built | QA-IN-25, QA-RQ-06 |
| BR-IN-04 | Deduct once at dispatch; acceptance none | Built | QA-IN-04, QA-DL-02 |
| BR-IN-05 | Receipt posts once; connector D flags only | Built | QA-IN-01, QA-SR-09 |
| BR-IN-06 | Reservation ≤ available | Built | QA-IN-02, QA-IN-06 |
| BR-IN-07 | Reserved stock isolated by request | Built | QA-IN-03, QA-IN-04, QA-DL-01 |
| BR-IN-08 | Dispatch ≤ reserved and ≤ usable; remainder stays | Built | QA-IN-04, QA-DL-01, QA-DL-03 |
| BR-IN-09 | Release once, active only | Built (service-level) | QA-IN-05; no action/UI (C19) |
| BR-IN-10 | Row locks; item-ID order | Built | QA-IN-06 |
| BR-IN-11 | Incomplete balance blocks reservation | Built | QA-IN-02, QA-IN-13 |
| BR-IN-12 | Return → held → usable/damaged/uncertain | Built | QA-IN-09, 10, QA-DL-05, QA-DL-06 |
| BR-IN-13 | Rejected supplier goods never in balances | Built | QA-IN-08, QA-SR-04 |
| BR-IN-14 | Append-only; linked reversal/adjustment | Built | QA-IN-14, QA-IN-27 |
| BR-IN-20 | Only Custodian records/reverses sale | Built | QA-IN-11 |
| BR-IN-21 | One sales line per item | Built | QA-IN-12 |
| BR-IN-22 | Sale ≤ available; reserved not sold | Built | QA-IN-03, 11, 12 |
| BR-IN-23 | No future sale date; Asia/Manila | Built | QA-IN-11 |
| BR-IN-24 | Late entry posts, flags, notifies | Built | QA-IN-13 |
| BR-IN-25 | Linked reversal once at original cost | Built | QA-IN-14, QA-IN-27 |
| BR-IN-30 | Only Custodian counts; recorded qty captured | Built | QA-IN-15 |
| BR-IN-31 | One pending count per balance | Built | QA-IN-15 |
| BR-IN-32 | Manager approves; counter cannot | Built | QA-IN-16 |
| BR-IN-33 | Approved adjustment posts once; ≥ reserved; clears flag | Built | QA-IN-16, QA-IN-18 |
| BR-IN-34 | Rejected count needs reason; no change; notify | Built | QA-IN-17 |
| BR-IN-40 | Moving weighted average; return reverses value | Built | QA-IN-01, QA-IN-19, QA-SR-04, QA-SR-10 |
| BR-IN-41 | Supplier return ≤ posted and ≤ available | Built (service-level) | QA-IN-19, QA-IN-20; no action/UI (C17) |
| BR-IN-42 | Manager maintains reorder point; audited old/new | Built | QA-IN-23 |
| BR-IN-43 | Reorder alert on crossing; no repeat; zero none | Built | QA-IN-21, QA-IN-23 |
| BR-IN-44 | Reorder review, coverage, no spend, no PR | Partial | QA-IN-22, QA-IN-23; reorder PR Planned (C4) |
| BR-IN-45 | Unique item code; three balances at zero | Built | QA-IN-24 |

---

## 5. Purchasing (PU)

| BR-ID | Rule (short) | Status | Scenario / reason |
|---|---|---|---|
| BR-PU-01 | PR only for uncovered shortfall > 0 | Built | QA-PU-01, QA-PU-09 |
| BR-PU-02 | Shortage or reorder PR; linked to PO coverage | Partial | QA-PU-01, QA-PU-11; reorder PR Planned (C4) |
| BR-PU-03 | PR does not authorize purchase | Built | QA-PU-01, QA-RQ-07, QA-IN-22 |
| BR-PU-04 | Purchasing Staff maintain suppliers; PO needs supplier, qty, price | Partial | QA-PU-02; supplier list only, no create/update/evaluate (QA-PU-13 Planned) |
| BR-PU-05 | New PO Pending Approval to Accounting | Built | QA-PU-02 |
| BR-PU-06 | Accounting yes/no with reason; no budget table | Built | QA-PU-03 |
| BR-PU-07 | Returned PO → For Revision → resubmit | Built | QA-PU-03 |
| BR-PU-08 | Place only exact approved version; change needs reapproval | Built | QA-PU-04, QA-PU-05 |
| BR-PU-09 | Every version and review retained | Built | QA-PU-03, QA-PU-04, QA-PU-10 |
| BR-PU-10 | Placed PO → receiving queue | Built | QA-PU-05, QA-SR-01 |
| BR-PU-11 | Cancel balance: Accounting only; RF stays; G review shows committed/remaining demand | Built | QA-PU-06, QA-SR-07 |
| BR-PU-12 | Cannot approve own PO | Built | QA-PU-07; role separation makes literal self-approval unreachable |
| BR-PU-13 | Follow up open POs; Accounting can see | Built | QA-PU-05, QA-PU-08 |
| BR-PU-14 | Cancel dead PR with reason; block draft/active PO; no PO/RF/stock change | Built | QA-PU-11; C21 resolved |

---

## 6. Supplier Receiving (SR)

| BR-ID | Rule (short) | Status | Scenario / reason |
|---|---|---|---|
| BR-SR-01 | Receive only against Placed/Partially Received | Built | QA-SR-01, QA-PU-05 |
| BR-SR-02 | Receipt records DR, invoice, receiver, delivered qty | Built | QA-SR-02 |
| BR-SR-03 | Accepted + rejected = delivered; note; partial | Built | QA-SR-02, QA-SR-03 |
| BR-SR-04 | Check outstanding; rejected stays outstanding | Built | QA-SR-03, QA-SR-05, QA-SR-12 |
| BR-SR-05 | Accepted posts once at PO price; rejected never | Built | QA-SR-04, QA-IN-08 |
| BR-SR-06 | Excess held as disputed; receipt ≤ balance; SDR | Built | QA-SR-05 |
| BR-SR-07 | SDR problem/qty/resolution; Open → Agreed → Resolved | Built | QA-SR-06, QA-SR-12; `/delivery/sdr` |
| BR-SR-08 | Commitment replace/credit/cancel; oldest-first; G | Built | QA-SR-07; `/delivery/sdr` |
| BR-SR-09 | PO partial until all received/cancelled | Built | QA-SR-03, QA-SR-08, QA-SR-12 |
| BR-SR-10 | Accepted receipt flags waiting requests; no repost | Built | QA-SR-09 |
| BR-SR-11 | Supporting documents attached | Planned | QA-SR-11; service/action only, no screen (C20) |
| BR-SR-12 | Supplier return reverses stock and value | Built (service-level) | QA-SR-10, QA-IN-20; no UI (C17) |

---

## 7. Internal Delivery (DL)

| BR-ID | Rule (short) | Status | Scenario / reason |
|---|---|---|---|
| BR-DL-01 | Dispatch only reserved, up to reserved | Built | QA-DL-01 |
| BR-DL-02 | Delivery person; one AR; partial dispatch | Built | QA-DL-01, QA-DL-02 |
| BR-DL-03 | Dispatch + AR in delivery queue (C) | Built | QA-DL-01, QA-DL-02 |
| BR-DL-04 | Requester inspects; partial acceptance | Built | QA-DL-02, QA-DL-03 |
| BR-DL-05 | Signed AR stores identity and time | Built | QA-DL-02, QA-DL-10 |
| BR-DL-06 | Acceptance ≤ in-transit; posts once | Built | QA-DL-02, QA-DL-03, QA-DL-11 |
| BR-DL-07 | Rejected line needs RDR; Pending Resolution | Built | QA-DL-03, QA-DL-04 |
| BR-DL-08 | Return to held; ≤ in-transit; once | Built | QA-DL-05, QA-DL-11 |
| BR-DL-09 | Inspect usable/damaged/uncertain | Built | QA-DL-06 |
| BR-DL-10 | Approver resolves replace/cancel | Built | QA-DL-07, QA-DL-08 |
| BR-DL-11 | Replacement/remaining need via F | Built | QA-DL-03, QA-DL-07 |
| BR-DL-12 | Fulfilled when all accepted/cancelled | Built | QA-DL-08, QA-DL-09 |
| BR-DL-13 | Delivery staff read-only in delivery states | Built | QA-DL-10 |

---

## 8. Records, audit, notifications (GN)

| BR-ID | Rule (short) | Status | Scenario / reason |
|---|---|---|---|
| BR-GN-01 | One transaction per business event | Built | QA-IN-27, QA-DL-12, QA-PU-09, QA-SR-12 |
| BR-GN-02 | Append-only; reversal/new version | Built | QA-IN-27, QA-PU-10, QA-RQ-12 |
| BR-GN-03 | Audit every event | Built | QA-RQ-12, QA-DL-12; every scenario SF-07 |
| BR-GN-04 | Blocked audit outside the transaction | Built | QA-DL-12, QA-RQ-09, QA-IN-18 |
| BR-GN-05 | In-system notifications; no email | Built | QA-RQ-12, QA-DL-12, QA-SR-12 |
| BR-GN-06 | Attachment belongs to one record | Built (service-level) | QA-SR-11; no screen (C20) |
| BR-GN-07 | End-to-end request timeline | Planned | QA-RQ-12; placeholder only |
| BR-GN-08 | Fictional data only | Built | README §4/§6; every scenario |

---

## 9. Branch coverage

### Requisition

| Branch | Outcomes | Scenario |
|---|---|---|
| RQ-D1 | no → loop | QA-RQ-06 |
| RQ-D1 | yes → save | QA-RQ-01, 05 |
| RQ-D2 | urgent / normal | QA-RQ-04 |
| RQ-D3 | all available | QA-RQ-01, 07 |
| RQ-D3 | some available | QA-RQ-02 |
| RQ-D3 | none/short | QA-RQ-08 |
| RQ-D4 | approve | QA-RQ-01 |
| RQ-D4 | partial approve | QA-RQ-02 |
| RQ-D4 | reject | QA-RQ-03 |
| RQ-D5 | cancel remaining | QA-RQ-10 (accepted limit) |
| RQ-T1 | Fulfilled | QA-RQ-01, QA-DL-08, QA-DL-09 |
| RQ-T2 | Rejected | QA-RQ-03 |
| RQ-T3 | Cancelled | QA-RQ-10 (accepted limit) |

### Inventory

| Branch | Outcomes | Scenario |
|---|---|---|
| IN-E1 | receipt → usable | QA-IN-01, QA-IN-08, QA-SR-04 |
| IN-E2 | reserve | QA-IN-02, QA-IN-06 |
| IN-E3 | release | QA-IN-05 |
| IN-E4 | dispatch | QA-IN-04, QA-DL-01 |
| IN-E5 | accept | QA-DL-02, QA-DL-03 |
| IN-E6 | return → held | QA-IN-09, QA-DL-05 |
| IN-E7 | inspect usable | QA-IN-09, QA-DL-06 |
| IN-E8 | inspect damaged | QA-IN-10, QA-DL-06 |
| IN-E9 | inspect uncertain | QA-IN-10, QA-DL-06 |
| IN-E10 | sale | QA-IN-11, QA-IN-12 |
| IN-E11 | sale reversal | QA-IN-14 |
| IN-E12 | approved adjustment | QA-IN-16, QA-IN-18 |
| IN-E13 | supplier return | QA-IN-19, QA-IN-20, QA-SR-10 |
| IN-S1 | future date blocked | QA-IN-11 |
| IN-S2 | duplicate blocked | QA-IN-12 |
| IN-S3 | over-available blocked | QA-IN-03, QA-IN-12 |
| IN-S4 | late entry flags | QA-IN-13 |
| IN-C1 | pending count blocked | QA-IN-15 |
| IN-C2 | approve / reject | QA-IN-16, QA-IN-17 |
| IN-C3 | self-approval guard | QA-IN-16 |
| IN-C4 | below reserved blocked | QA-IN-18 |
| IN-V1 | value in/out/average | QA-IN-19 |
| IN-R1 | reorder alert / none | QA-IN-21, QA-IN-23 |
| IN-R2 | covered / reorder PR | QA-IN-22, QA-IN-23 (PR Planned) |
| IN-R3 | point change/zero | QA-IN-23 |

### Purchasing and Supplier Receiving

| Branch | Outcomes | Scenario |
|---|---|---|
| PU-D1 | no PR / PR | QA-PU-01 |
| PU-D2 | supplier not suitable / suitable | QA-PU-13 (Planned), QA-PU-02 |
| PU-D3 | return / approve | QA-PU-03 |
| PU-D4 | changed / unchanged | QA-PU-04, QA-PU-05 |
| PU-D5 | cancel balance | QA-PU-06 |
| PU-D6 | self-approval blocked | QA-PU-07 |
| PU-D7 | cancel dead PR / blocked | QA-PU-11 |
| PU-T1 | Open / Covered / Cancelled | QA-PU-11 |
| PU-T2 | all PO states | QA-PU-02…06, QA-SR-08 |
| SR-D1 | receivable / not | QA-SR-01 |
| SR-D2 | accepted > 0 / rejected only | QA-SR-02, QA-SR-04 |
| SR-D3 | within / over outstanding | QA-SR-03, QA-SR-05 |
| SR-D4 | equality / mismatch | QA-SR-02 |
| SR-D5 | settled / SDR | QA-SR-03, QA-SR-06 |
| SR-D6 | replace / credit / cancel | QA-SR-07 |
| SR-D7 | Closed / Partially Received | QA-SR-08 |
| SR-T1 | Open / Agreed / Resolved | QA-SR-06, QA-SR-07 |

### Internal Delivery

| Branch | Outcomes | Scenario |
|---|---|---|
| DL-D1 | blocked / dispatch | QA-DL-01 |
| DL-D2 | accept / RDR | QA-DL-02, QA-DL-03 |
| DL-D3 | split | QA-DL-03 |
| DL-D4 | wrong / correct signer | QA-DL-10 |
| DL-D5 | usable / damaged / uncertain | QA-DL-06 |
| DL-D6 | replace / cancel | QA-DL-07, QA-DL-08 |
| DL-D7 | Fulfilled / F | QA-DL-08, QA-DL-09 |
| DL-T1 | AR signed | QA-DL-02 |
| DL-T2 | Fulfilled | QA-DL-08 |
| DL-T3 | Pending Resolution | QA-DL-04 |
| DL-T4 | Replacement Approved | QA-DL-07 |
| DL-T5 | Held | QA-DL-05, QA-DL-06 |

---

## 10. Connector coverage

| Connector | Path | Scenario(s) | What must be proven |
|---|---|---|---|
| A | Requisition → Inventory | QA-RQ-01, QA-RQ-07 | Approved RF queue only; no reservation or stock; custodian notified |
| B | Inventory → Purchasing | QA-RQ-08, QA-PU-01 | One PR for uncovered quantity; no spend; no duplicate demand |
| C | Inventory → Delivery | QA-DL-01, QA-DL-02 | Dispatch/AR queue only; stock deducted once at dispatch |
| D | Supplier Receiving → Inventory | QA-SR-09 | Flag waiting requests only; no repost; no automatic fulfilment |
| E | Purchasing → Supplier Receiving | QA-PU-05, QA-SR-01 | Placed PO queue with expected quantities; no stock |
| F | Delivery → Inventory | QA-DL-03, QA-DL-07 | Remaining/replacement need queue; no duplicate issue |
| G | Supplier Receiving → Purchasing | QA-PU-06, QA-PU-11, QA-SR-07 | Cancel balance reopens PR demand with committed/remaining quantities; notification opens the PR queue; SDR context is visible to Accounting; a dead PR can be cancelled; requisition stays open; no stock |

---

## 11. Role and screen coverage

| Role | Scenario(s) | Checks |
|---|---|---|
| requester | QA-RQ-01, 05, 09, QA-DL-02, QA-DL-10 | create, own requests, accept/sign, RDR visibility |
| requisition approver | QA-RQ-01, 03, 09, QA-DL-07, QA-DL-08 | approval queue, rejected reviews, all requests, RDR decisions |
| inventory custodian | QA-IN-01…27, QA-SR-02…12, QA-DL-01 | items, issue queue, AR prep, dispatch, adjustments, sales, receiving, returns |
| inventory manager | QA-IN-16, 17, 21, 23, QA-PU-08 | adjustments, reorder point, low-stock review (placeholder) |
| purchasing staff | QA-PU-01…11, QA-SR-06/07 | PR queue, demand review, PR cancellation, PO editor, open PO follow-up, supplier list (placeholder) |
| accounting associate | QA-PU-03, 04, 06, 08 | accounting review, open PO follow-up, balance cancellation |
| delivery operations | QA-DL-01, 05, 10; QA-SR-01 | internal queue, acceptance (view), return receiving, read-only request detail |
| system administrator | QA-RQ-09, QA-RQ-12, QA-DL-10 | all screens (accepted limit), no account admin, actions role-blocked |

---

## 12. Existing automated coverage

These Vitest files already exercise part of the suite. DB-backed files skip when `TEST_DATABASE_URL` is unset.

| Module | Test file | Related scenarios |
|---|---|---|
| inventory | `stock.service.test.ts` | QA-IN-01…27 stock events |
| inventory | `stock-concurrency.service.test.ts` | QA-IN-04, 06, 07, 27 |
| inventory | `reorder.service.test.ts` | QA-IN-21…23 |
| inventory | `inventory-events.service.test.ts` | QA-IN-01, 11, 13, 19 |
| inventory | `item.service.test.ts` | QA-IN-23, 24 |
| inventory | `quantity.service.test.ts` | QA-IN-25 |
| requisition | `requisition.service.test.ts` | QA-RQ-01…11 |
| requisition | `requisition.actions.test.ts` | QA-RQ-09 |
| requisition | `requisition.can-view-requisition.util.test.ts` | QA-DL-10 |
| purchasing | `purchase-order.*.test.ts` | QA-PU-02…11; QA-SR-07 (`purchase-order.review-context.service.test.ts`) |
| purchasing | `purchase-requisition.*.test.ts` | QA-PU-01, 11; demand review and PR cancellation |
| purchasing | `supplier.service.test.ts` | QA-PU-13 (list only) |
| delivery | `supplier-receiving.service.test.ts` | QA-SR-01…09, 12 |
| delivery | `supplier-discrepancy.service.test.ts` | QA-SR-06, 07 |
| delivery | `internal-delivery.service.test.ts` | QA-DL-02…10 |
| delivery | `receiving-lines.test.ts` | QA-SR-02 |
| core | `authorization.service.test.ts` | QA-RQ-09, QA-PU-07, QA-DL-10 |
| core | `notification.service.test.ts` | QA-RQ-12, QA-DL-12 |
| core | `notification-href.util.test.ts` | QA-PU-06, QA-PU-11 notification routing |
| core | `attachment.service.test.ts` | QA-SR-11 (Planned) |
| core | `audit.service.test.ts` | QA-DL-12, QA-IN-27 |

---

## 13. Uncovered or partial rules

| BR-ID | Reason | Tracking |
|---|---|---|
| BR-AC-02 | Admin sees every screen; other role scopes are built | C11 |
| BR-AC-08 | No account administration/deactivation service or screen | QA-RQ-12 Planned |
| BR-RQ-10 | Manager For Delivery gate missing; Fulfilled built | C2, QA-RQ-10 |
| BR-RQ-13 | No standalone remaining-balance cancellation; header Cancelled unreachable | C3/C9 accepted limit, QA-RQ-10; PR-side closure QA-PU-11 |
| BR-IN-09 | Service only; no action/UI | C19, QA-IN-05 |
| BR-IN-41 | Service only; no supplier-return action/UI | C17, QA-IN-20 |
| BR-IN-44 | Reorder alert/coverage built; reorder PR missing | C4, QA-IN-23 |
| BR-PU-02 | Shortage PR built; reorder PR missing | C4, QA-PU-12 |
| BR-PU-04 | PO preparation built; supplier create/update/evaluate missing | QA-PU-13 |
| BR-SR-07 | SDR screen and backend built | QA-SR-06 |
| BR-SR-08 | SDR/commitment screen and backend built | QA-SR-07 |
| BR-SR-11 | No attachment UI | C20, QA-SR-11 |
| BR-SR-12 | Service only; no UI | C17, QA-SR-10 |
| BR-GN-06 | Service/action only; no upload UI | C20, QA-SR-11 |
| BR-GN-07 | Timeline is a placeholder | QA-RQ-12 |

**Resolved:** PR `Cancelled` is now reachable through `cancelPurchaseRequisitionService`, which is covered by QA-PU-11 and BR-PU-14. C3/C9 remain accepted prototype limits because requisition header cancellation still has no action.

---

## 14. Sign-off

| Check | Status |
|---|---|
| 103 BR IDs have a scenario or a recorded reason | [ ] |
| Every branch in section 9 has a scenario | [ ] |
| Every connector A–G has a scenario | [ ] |
| Every Built scenario passes on the deployed site | [ ] |
| Planned scenarios are recorded and excluded | [ ] |
| All S1 defects are closed or accepted | [ ] |
| Conflicts C1–C21 are reviewed | [ ] |
| `README.md` baseline and seed are current | [ ] |
