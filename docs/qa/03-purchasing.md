# 03 — Purchasing (PU) and Supplier Receiving (SR)

**Scope:** Purchase Requisitions, Purchase Orders, Accounting review, revisions, placement, open PO follow-up, supplier receiving, SDRs and commitments, connector D/E/G, and the Purchasing side of connector B.

**Placement note:** Supplier Receiving is grouped here as requested. The code lives in `src/modules/delivery` and the screens are under `/delivery/receiving`. This is an organizational choice only (C5 in [CONFLICTS.md](CONFLICTS.md)).

**Read first:** [README.md](README.md) for actors, seed data, fixtures, conventions, and success factors. [CONFLICTS.md](CONFLICTS.md) for C4 (reorder PR), C13 (DR signature), C17 (supplier return), C20 (attachments), C21 (PR cancellation, resolved), and C3/C9 (requisition header cancellation, accepted prototype limit).

---

## 1. Branch map

### Purchasing

| ID | Branch / terminal | Outcomes | BR-IDs |
|---|---|---|---|
| PU-D1 | Uncovered shortfall > 0? | no → no PR; yes → PR Open | BR-PU-01, 02 |
| PU-D2 | Supplier meets requirements? | no → evaluate another; yes → prepare PO | BR-PU-04 |
| PU-D3 | Accounting budget decision | no → For Revision with reason; yes → Approved, version stored | BR-PU-05, 06, 09 |
| PU-D4 | Changed after approval? | yes → new version, reapproval; no → place | BR-PU-08, 09 |
| PU-D5 | Cancel PO balance? | Accounting only; whole remaining balance | BR-PU-11 |
| PU-D6 | Self-approval? | blocked | BR-PU-12, AC-06 |
| PU-D7 | Cancel dead PR? | open + reason + no draft/active PO → Cancelled; otherwise blocked | BR-PU-14 |
| PU-T1 | PR states | Open / Covered / Cancelled | BR-PU-02, 11, 14 |
| PU-T2 | PO states | Pending Approval / For Revision / Approved / Placed / Partially Received / Closed / Cancelled | BR-PU-05, 07, 08 |
| PU-C-B | Connector B in | PR from Inventory | BR-PU-01 |
| PU-C-E | Connector E out | placed PO to Supplier Receiving | BR-PU-10, SR-01 |
| PU-C-G | Connector G in | reopened PR demand review in the PR queue | BR-PU-11, 14 |

### Supplier Receiving

| ID | Branch / terminal | Outcomes | BR-IDs |
|---|---|---|---|
| SR-D1 | PO receivable? | Placed or Partially Received only | BR-SR-01 |
| SR-D2 | Accepted quantity > 0? | no → rejected only, no stock; yes → post usable once | BR-SR-03, 05 |
| SR-D3 | Delivered ≤ outstanding? | no → blocked, excess by SDR; yes → inspect | BR-SR-04, 06 |
| SR-D4 | Accepted + rejected = delivered? | no → blocked; yes → continue | BR-SR-03 |
| SR-D5 | PO balance or discrepancy remains? | no → close/settle; yes → SDR | BR-SR-07, 09 |
| SR-D6 | Agreed action | replace / credit / cancel balance | BR-SR-08 |
| SR-D7 | All lines received or cancelled? | yes → Closed; no → Partially Received | BR-SR-09 |
| SR-T1 | SDR states | Open / Agreed / Resolved | BR-SR-07, 08 |
| SR-C-D | Connector D out | flag waiting requests; no stock | BR-SR-10, IN-05 |
| SR-C-E | Connector E in | placed PO and expected quantities | BR-PU-10, SR-01 |
| SR-C-G | Connector G out | demand review after cancellation/failure | BR-SR-08, PU-11 |

---

## 2. Scenario index

| ID | Title | Category | Status |
|---|---|---|---|
| QA-PU-01 | Shortage PR only for uncovered quantity above zero | Happy / Negative | Built (must pass) |
| QA-PU-02 | PO validation and Pending Approval handoff | Happy / Boundary | Built (must pass) |
| QA-PU-03 | Accounting return → For Revision → resubmit → approve | Alternate / Exception | Built (must pass) |
| QA-PU-04 | Exact-version approval and reapproval after change | Negative / Idempotency | Built (must pass) |
| QA-PU-05 | Place approved PO; connector E; no stock | Happy / Handoff | Built (must pass) |
| QA-PU-06 | Cancel PO balance; requisition stays open; G review | Exception / Handoff | Built (must pass) |
| QA-PU-07 | Self-approval and role separation | Permission | Built (must pass) |
| QA-PU-08 | Open PO follow-up visibility | AC | Built (must pass) |
| QA-PU-09 | Two POs claim the same PR demand | Concurrency | Built (must pass) |
| QA-PU-10 | PO versions and earlier reviews retained | Append-only / GN | Built (must pass) |
| QA-PU-11 | PR coverage Open → Covered → reopened → cancelled | Alternate | Built (must pass) |
| QA-PU-12 | Reorder PR | Alternate | Planned (pending) |
| QA-PU-13 | Supplier create/update/evaluate | Alternate | Planned (pending) |
| QA-SR-01 | Receive only against a Placed or Partially Received PO | Negative | Built (must pass) |
| QA-SR-02 | Receipt fields; accepted + rejected = delivered; note | Happy / Boundary | Built (must pass) |
| QA-SR-03 | Check against outstanding; rejected stays outstanding | Happy / Boundary | Built (must pass) |
| QA-SR-04 | Accepted posts once at PO price; rejected never | Happy / Idempotency | Built (must pass) |
| QA-SR-05 | Excess over balance blocked; SDR records it | Negative | Built (must pass) |
| QA-SR-06 | SDR Open → Agreed → Resolved; credited not re-reported | Alternate | Built (must pass) |
| QA-SR-07 | Commitment replace/credit/cancel; oldest-first; G | Alternate / Handoff | Built (must pass) |
| QA-SR-08 | PO Partially Received then Closed | Happy / Exception | Built (must pass) |
| QA-SR-09 | Connector D flags waiting requests; no repost | Handoff / Negative | Built (must pass) |
| QA-SR-10 | Supplier return reverses stock and value | Alternate | Built (service-level; UI blocked) |
| QA-SR-11 | A document attachment belongs to one record | GN | Planned (pending) |
| QA-SR-12 | Concurrent receipts and cancel-vs-receive | Concurrency / GN | Built (must pass) |

---

## 3. Purchasing scenarios

### QA-PU-01 — Shortage PR only for uncovered quantity above zero

| Field | Value |
|---|---|
| BR-IDs | BR-PU-01, 02, 03; BR-RQ-09; BR-GN-03, 04 |
| Flow branch | PU-D1 shortfall > 0 → PR Open; connector B |
| Actor / role | REQ-ROSA; APPR-MARITES; CUST-LIZA; PUR-CARLA |
| Status | Built (must pass) |

**Preconditions**
- Item `ITEM-PR-01` created with 0.000 usable and reorder point 0.000.
- RF for 10.000 approved; CUST-LIZA marked Awaiting Stock.

**Steps**
1. CUST-LIZA creates a PR for 10.000 → Expected: one PR Open, linked to the RF line; purchasing queue.
2. Check the PR line → Expected: requested 10.000; linked requisition line; no PO yet.
3. Try a second PR for the same line → Expected: blocked “open purchase request already covers”.
4. PUR-CARLA opens the PR → Expected: no purchase authorization; only a request.
5. Try to create a PR for an item with no shortfall → Expected: no form path; if forced, service blocks.

**Success factor checks**
- [ ] SF-01 RF remains Awaiting Stock; PR Open.
- [ ] SF-02 PR requested 10.000; no stock quantity changes.
- [ ] SF-03 no stock change from PR creation.
- [ ] SF-04 N/A — no dispatch.
- [ ] SF-05 N/A — no value change.
- [ ] SF-06 RF history already records Awaiting Stock; PR has no status history.
- [ ] SF-07 PR create audit exists; duplicate blocked.
- [ ] SF-08 purchasing role notified; no email.
- [ ] SF-09 connector B creates a queue item only; no stock or PO.
- [ ] SF-10 one PR per uncovered line at a time.
- [ ] SF-11 PR does not authorize spending; no PO is created automatically.
- [ ] SF-12 failed PR leaves no header or line.

---

### QA-PU-02 — PO validation and Pending Approval handoff

| Field | Value |
|---|---|
| BR-IDs | BR-PU-04, 05; BR-IN-03 |
| Flow branch | PU-D2 yes → PU-D3 Pending Approval |
| Actor / role | PUR-CARLA |
| Status | Built (must pass) |

**Preconditions**
- QA-PU-01 PR is Open for 10.000.

**Steps**
1. Open the PO editor from the PR → Expected: supplier, terms, line qty, and price fields.
2. Submit with no supplier → Expected: blocked.
3. Submit with quantity 0 → Expected: blocked.
4. Submit with price 0.00 → Expected: blocked.
5. Submit with price `100.001` → Expected: blocked; price allows 2 decimals.
6. Submit valid: SUP-001, qty 10.000, price `100.00` → Expected: PO Pending Approval, version 1 snapshot; Accounting notified.
7. Check stock and PR → Expected: no stock change; PR Open until approval.

**Success factor checks**
- [ ] SF-01 PO Pending Approval; PR still Open.
- [ ] SF-02 ordered 10.000; no stock quantity change.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 snapshot totals use the submitted price.
- [ ] SF-06 PO version 1 snapshot exists; no status history table for PO.
- [ ] SF-07 create audit exists; invalid attempts blocked in validation.
- [ ] SF-08 Accounting notified; no email.
- [ ] SF-09 no connector E yet; connector B was the PR only.
- [ ] SF-10 one version 1 for the PO.
- [ ] SF-11 invalid PO is not saved; no stock or PR coverage change.
- [ ] SF-12 failed create leaves no PO header, line, or revision.

---

### QA-PU-03 — Accounting return → For Revision → resubmit → approve

| Field | Value |
|---|---|
| BR-IDs | BR-PU-06, 07, 09 |
| Flow branch | PU-D3 no → For Revision → revise → Pending Approval |
| Actor / role | ACCT-PAOLO; PUR-CARLA |
| Status | Built (must pass) |

**Preconditions**
- One PO Pending Approval, version 1, from QA-PU-02.

**Steps**
1. ACCT-PAOLO returns the PO with reason “Budget not available this month” → Expected: For Revision; reason stored on version 1; Purchasing notified.
2. Check the PO → Expected: no approval; cannot be placed.
3. PUR-CARLA revises the line to 8.000 at 90.00 → Expected: version 2 Pending Approval; new snapshot; version 1 retained.
4. ACCT-PAOLO approves version 2 with reason “Budget approved” → Expected: Approved; approver and timestamp stored.
5. Check revisions → Expected: v1 returned with reason; v2 approved.
6. Try to place the old version → Expected: blocked; current version must be approved.

**Success factor checks**
- [ ] SF-01 Pending Approval → For Revision → Pending Approval → Approved.
- [ ] SF-02 ordered quantity changes only in the new version.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 snapshot v1 and v2 totals are correct.
- [ ] SF-06 rejection/approval reasons and timestamps are retained.
- [ ] SF-07 return, revise, and approve audits exist.
- [ ] SF-08 Purchasing notified on return; Accounting notified on revise; no email.
- [ ] SF-09 no connector E until placement.
- [ ] SF-10 one revision row per version; no overwrite.
- [ ] SF-11 no placement before approval; earlier approval is not reused.
- [ ] SF-12 failed revise leaves the previous version intact.

---

### QA-PU-04 — Exact-version approval and reapproval after change

| Field | Value |
|---|---|
| BR-IDs | BR-PU-08, 09; BR-GN-03 |
| Flow branch | PU-D4 changed after approval → reapprove |
| Actor / role | PUR-CARLA; ACCT-PAOLO |
| Status | Built (must pass) |

**Preconditions**
- One PO approved at version 1; not placed.

**Steps**
1. Confirm the PO is Approved and eligible to place; do not place it yet → Expected: current version is approved.
2. PUR-CARLA revises the supplier or quantity before placement → Expected: version 2 Pending Approval; approval fields reset.
3. Try to place immediately → Expected: blocked “current version has not been approved”.
4. ACCT-PAOLO approves version 2 → Expected: Approved.
5. Place → Expected: Placed; version 2 is the placed commitment.
6. Try to revise after placement → Expected: blocked; only For Revision or Approved before placement can be revised.

**Success factor checks**
- [ ] SF-01 status Pending → Approved → Pending → Approved → Placed.
- [ ] SF-02 ordered quantities match the approved version.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 snapshot totals match the approved version.
- [ ] SF-06 version and review rows record who/when/what.
- [ ] SF-07 revise/approve/place audits exist; blocked placement audited.
- [ ] SF-08 Accounting and Purchasing notifications are correct; no email.
- [ ] SF-09 connector E fires only on placement.
- [ ] SF-10 one version increment per save; no duplicate.
- [ ] SF-11 a changed PO cannot use the earlier approval.
- [ ] SF-12 failed revise leaves version 1 approved and unchanged.

---

### QA-PU-05 — Place approved PO; connector E; no stock

| Field | Value |
|---|---|
| BR-IDs | BR-PU-08, 10, 13; BR-SR-01 |
| Flow branch | PU-D4 no → place → connector E |
| Actor / role | PUR-CARLA; ACCT-PAOLO |
| Status | Built (must pass) |

**Preconditions**
- One PO Approved at the current version, not placed.

**Steps**
1. PUR-CARLA places the PO → Expected: Placed; orderedAt stored.
2. Check Supplier Receiving queue → Expected: PO appears with expected quantities.
3. Check stock → Expected: no change.
4. Check open PO follow-up → Expected: PO appears as open.
5. Check notifications → Expected: delivery operations notified.
6. Try to place again → Expected: blocked; only Approved can be placed.

**Success factor checks**
- [ ] SF-01 Approved → Placed; no further status change.
- [ ] SF-02 ordered lines and quantities are unchanged.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 snapshot value is unchanged.
- [ ] SF-06 placed timestamp and actor are stored.
- [ ] SF-07 place and duplicate-block audits exist.
- [ ] SF-08 delivery operations notified; no email.
- [ ] SF-09 connector E is a queue item only; no stock.
- [ ] SF-10 one place event per PO.
- [ ] SF-11 placement does not receive stock or close the PO.
- [ ] SF-12 failed place leaves the PO Approved.

---

### QA-PU-06 — Cancel PO balance; requisition stays open; G review

| Field | Value |
|---|---|
| BR-IDs | BR-PU-11; BR-RQ-13; BR-SR-08 |
| Flow branch | PU-D5 cancel balance → PR reopened → connector G |
| Actor / role | ACCT-PAOLO; PUR-CARLA; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A placed PO for 10.000 of `QA-CANCEL`; receive 4.000 accepted; 6.000 outstanding. The source RF is Awaiting Stock.

**Steps**
1. ACCT-PAOLO cancels the remaining balance with reason “Supplier cannot complete” → Expected: remaining 6.000 cancelled; accepted 4.000 preserved; PO Closed because something was accepted.
2. Open the Purchasing notification → Expected: it opens `/purchasing/requisitions` with action `Review demand`, not the cancelled PO.
3. Check the PR in the queue → Expected: reopened Open with committed 4.000 and remaining 6.000, a `Reopened after cancellation` badge, and the uncovered line highlighted.
4. Check the RF → Expected: still Awaiting Stock; not cancelled.
5. Check stock → Expected: no change; 4.000 accepted remains.
6. Try to cancel again → Expected: blocked; already cancelled/no balance.
7. Try to cancel as PUR-CARLA → Expected: forbidden.

**Success factor checks**
- [ ] SF-01 PO Closed; PR Open; RF still Awaiting Stock.
- [ ] SF-02 accepted 4.000; cancelled 6.000; outstanding 0.000 on the PO.
- [ ] SF-03 stock unchanged at 4.000.
- [ ] SF-04 N/A.
- [ ] SF-05 value unchanged; no stock reversal for accepted goods.
- [ ] SF-06 cancellation reason, actor, and time stored.
- [ ] SF-07 cancel audit exists; blocked repeat/role audited.
- [ ] SF-08 purchasing receives `purchase_requisition_reopened`, and the action opens the PR queue; no email.
- [ ] SF-09 connector G reopens the PR with correct committed/remaining quantities and the reopened marker; no stock moved.
- [ ] SF-10 one cancellation per PO.
- [ ] SF-11 the requisition is not cancelled; accepted receipts are not erased.
- [ ] SF-12 failed cancel leaves the PO balance unchanged.

---

### QA-PU-07 — Self-approval and role separation

| Field | Value |
|---|---|
| BR-IDs | BR-PU-12; BR-AC-06; BR-AC-03; BR-GN-03, 04 |
| Flow branch | PU-D6 self-approval guard |
| Actor / role | PUR-CARLA; ACCT-PAOLO; ADMIN-GRACE |
| Status | Built (must pass) |

**Preconditions**
- One PO Pending Approval prepared by PUR-CARLA.

**Steps**
1. PUR-CARLA tries to open the Accounting review action → Expected: forbidden; blocked audit.
2. ADMIN-GRACE opens Accounting review → Expected: screen may open; approve action blocked by role.
3. ACCT-PAOLO approves → Expected: allowed.
4. Check the audit → Expected: blocked role attempts recorded; no status change.

**Success factor checks**
- [ ] SF-01 PO stays Pending Approval until Accounting approves.
- [ ] SF-02 quantities unchanged.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 no history row for blocked attempts.
- [ ] SF-07 blocked role and admin attempts audited.
- [ ] SF-08 no duplicate approval notification; no email.
- [ ] SF-09 N/A.
- [ ] SF-10 one approval event.
- [ ] SF-11 the preparer cannot approve; the admin cannot approve as another role.
- [ ] SF-12 blocked attempts leave the PO unchanged.

**Note:** one role per user makes literal self-approval structurally impossible. The explicit `preparedBy === actor` check is defense-in-depth.

---

### QA-PU-08 — Open PO follow-up visibility

| Field | Value |
|---|---|
| BR-IDs | BR-PU-13; BR-AC-02, 03 |
| Flow branch | Open PO follow-up screen |
| Actor / role | PUR-CARLA; ACCT-PAOLO; CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- One Placed PO and one Partially Received PO.

**Steps**
1. Open open PO follow-up as PUR-CARLA → Expected: both POs listed with outstanding quantities and expected terms.
2. Open as ACCT-PAOLO → Expected: allowed.
3. Open as CUST-LIZA → Expected: forbidden; blocked audit.
4. Check a closed/cancelled PO → Expected: not listed as open.

**Success factor checks**
- [ ] SF-01 listed statuses match the PO state.
- [ ] SF-02 outstanding quantities are correct.
- [ ] SF-03 no stock change by viewing.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 N/A.
- [ ] SF-07 blocked custodian access audited.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 N/A.
- [ ] SF-11 closed/cancelled POs are not shown as open.
- [ ] SF-12 N/A — read-only.

---

### QA-PU-09 — Two POs claim the same PR demand

| Field | Value |
|---|---|
| BR-IDs | BR-PU-01, 02; BR-GN-01 |
| Flow branch | PU-D1 concurrent PR coverage |
| Actor / role | PUR-CARLA in two sessions |
| Status | Built (must pass) |

**Preconditions**
- One Open PR for 10.000; no PO.

**Steps**
1. Open the PO editor in two sessions → Expected: both show 10.000 remaining.
2. Create a PO for 10.000 from both at the same time → Expected: one succeeds; the other is blocked “remaining quantity” or “PR no longer open”.
3. Check the PR → Expected: one draft/PO coverage; no double demand.
4. Try to create a second PO for 0.001 after the first draft → Expected: blocked if the first draft reserves the whole demand.

**Success factor checks**
- [ ] SF-01 PR Open or Covered, never double-covered.
- [ ] SF-02 only one PO line set claims the 10.000.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 one snapshot for the winning PO.
- [ ] SF-06 N/A.
- [ ] SF-07 winning and losing attempts audited.
- [ ] SF-08 no duplicate Accounting notification; no email.
- [ ] SF-09 no connector E until approval/placement.
- [ ] SF-10 one PO create event per demand.
- [ ] SF-11 PR demand is not duplicated; no over-ordering.
- [ ] SF-12 losing transaction leaves no PO header or line.

---

### QA-PU-10 — PO versions and earlier reviews retained

| Field | Value |
|---|---|
| BR-IDs | BR-PU-09; BR-GN-02 |
| Flow branch | PU-D3/D4 revision history |
| Actor / role | PUR-CARLA; ACCT-PAOLO |
| Status | Built (must pass) |

**Preconditions**
- PO v1 approved; v2 created and approved after a change.

**Steps**
1. Open the PO revision history → Expected: v1 snapshot, v1 reviewer/reason/time; v2 snapshot, v2 reviewer/reason/time.
2. Compare v1 and v2 → Expected: earlier supplier/line/price values are unchanged.
3. Try to edit a revision row → Expected: no application path.
4. Check audit → Expected: create, approve v1, revise, approve v2.

**Success factor checks**
- [ ] SF-01 current version is v2; status Approved.
- [ ] SF-02 current quantities match v2.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 both snapshots preserve their totals.
- [ ] SF-06 reviewer, reason, and timestamp per version.
- [ ] SF-07 revision and approval audits exist.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 unique `(purchase_order_id, version_no)`.
- [ ] SF-11 earlier commitments are not overwritten.
- [ ] SF-12 failed revise leaves the current version intact.

---

### QA-PU-11 — PR coverage Open → Covered → reopened → cancelled

| Field | Value |
|---|---|
| BR-IDs | BR-PU-02, 11, 14 |
| Flow branch | PR status coverage; PU-D7 cancel dead PR |
| Actor / role | PUR-CARLA; ACCT-PAOLO |
| Status | Built (must pass) |

**Preconditions**
- One Open PR for 10.000.

**Steps**
1. Create a PO for 10.000 → Expected: PR remains Open while the PO is a draft/pending.
2. Accounting approves the PO → Expected: PR Covered; 10.000 committed.
3. Accounting cancels the PO balance before receipt → Expected: PR reopens Open; demand visible again.
4. Check a partially covered PR → Expected: Open with committed and remaining quantities shown per line.
5. As PUR-CARLA, cancel the reopened PR with a reason and no linked PO → Expected: PR Cancelled and removed from the queue; no PO, RF, or stock change; Custodian notified.
6. Try to cancel an open PR with a draft or active PO → Expected: blocked with the blocking PO named.
7. Try to cancel a covered or already-cancelled PR, use a short reason, or act as another role → Expected: each blocked and audited.
8. Cancel an open PR linked only to closed or cancelled POs → Expected: allowed; those PO states do not block.

**Success factor checks**
- [ ] SF-01 PR Open → Covered → Open → Cancelled.
- [ ] SF-02 committed and uncovered quantities are correct.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 coverage audit rows exist for cover/reopen; cancel stores a reason and remaining quantity.
- [ ] SF-07 cover/reopen/cancel and blocked audits exist.
- [ ] SF-08 Custodian notified on PR cancellation; no email.
- [ ] SF-09 connector G reopens demand; PR cancellation moves no stock or PO.
- [ ] SF-10 one coverage row per PR.
- [ ] SF-11 a cancelled PR is skipped by coverage; cancellation is blocked while a draft/active PO exists and leaves the RF unchanged.
- [ ] SF-12 failed coverage refresh or cancellation leaves the previous status and no partial writes.

**Limit:** C21 (PR Cancelled unreachable) is resolved. C3/C9 remain accepted prototype limits: cancelling a PR does not cancel the RF or release reservations.

---

### QA-PU-12 — Reorder PR

| Field | Value |
|---|---|
| BR-IDs | BR-PU-02; BR-IN-44 |
| Flow branch | PU-D1 reorder branch |
| Actor / role | CUST-LIZA; PUR-CARLA |
| Status | Planned (pending) |

**Preconditions**
- An item at or below its reorder point with no open PR/PO coverage.

**Steps**
1. Trigger the reorder alert → Expected: alert to custodian and manager; no PR.
2. Custodian checks coverage and enters the extra quantity → Expected per proposal: create a reorder PR.
3. Purchasing receives the reorder PR → Expected: queue item with no requisition line.

**Success factor checks**
- [ ] SF-01 no requisition status change.
- [ ] SF-02 reorder quantity is a request, not a stock quantity.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 N/A.
- [ ] SF-06 no requisition history.
- [ ] SF-07 audit for the reorder PR.
- [ ] SF-08 purchasing notified; no email.
- [ ] SF-09 connector B queue item only.
- [ ] SF-10 one reorder PR per review.
- [ ] SF-11 reorder point does not authorize spending.
- [ ] SF-12 failed reorder PR leaves no header.

**Current code:** no reorder PR. Do not count as a failure (C4).

---

### QA-PU-13 — Supplier create/update/evaluate

| Field | Value |
|---|---|
| BR-IDs | BR-PU-04 |
| Flow branch | PU-D2 supplier evaluation |
| Actor / role | PUR-CARLA |
| Status | Planned (pending) |

**Preconditions**
- Three seeded suppliers.

**Steps**
1. Open the supplier list → Expected: list exists (placeholder today).
2. Create a supplier → Expected per proposal: Purchasing Staff maintain supplier records.
3. Edit contact details → Expected: saved and audited.
4. Evaluate a supplier on price, quality, availability, reliability → Expected: recorded.

**Success factor checks**
- [ ] SF-01 supplier record status/fields correct.
- [ ] SF-02 no quantity changes.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 N/A.
- [ ] SF-07 supplier create/update audit.
- [ ] SF-08 no email.
- [ ] SF-09 N/A.
- [ ] SF-10 one supplier per name/code.
- [ ] SF-11 non-Purchasing roles cannot edit suppliers.
- [ ] SF-12 failed create leaves no supplier row.

**Current code:** `listSuppliersService` only; no create/update/evaluate. Planned.

---

## 4. Supplier Receiving scenarios

### QA-SR-01 — Receive only against a Placed or Partially Received PO

| Field | Value |
|---|---|
| BR-IDs | BR-SR-01; BR-PU-10 |
| Flow branch | SR-D1 receivable guard |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- One PO Pending Approval; one Approved; one Placed; one Closed.

**Steps**
1. Open receiving for the Pending PO → Expected: not in the receiving queue.
2. Open receiving for the Approved PO → Expected: not in the queue.
3. Open receiving for the Placed PO → Expected: allowed.
4. Try to POST a receipt for a Closed PO by URL → Expected: blocked.
5. Sign in as OPS-ARNEL and try to record a receipt → Expected: forbidden; view-only queue.

**Success factor checks**
- [ ] SF-01 no PO status changes on refused attempts.
- [ ] SF-02 no quantities change.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 N/A.
- [ ] SF-07 blocked role/status attempts audited.
- [ ] SF-08 no email.
- [ ] SF-09 connector E only queues placed POs.
- [ ] SF-10 no receipt event on refused attempts.
- [ ] SF-11 unapproved/closed POs cannot receive stock.
- [ ] SF-12 refused attempts leave no receipt.

---

### QA-SR-02 — Receipt fields; accepted + rejected = delivered; note

| Field | Value |
|---|---|
| BR-IDs | BR-SR-02, 03 |
| Flow branch | SR-D4 equality; SR-D2 accept/reject |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- FIX-PO-10: 10.000 outstanding on `ITEM-PO-10`.

**Steps**
1. Open the receipt form → Expected: DR number, invoice number, receiver, line delivered/accepted/rejected/notes.
2. Submit with blank DR number → Expected: blocked.
3. Submit delivered 10.000, accepted 6.000, rejected 3.000 → Expected: blocked; must equal 10.000.
4. Submit rejected 4.000 with no note → Expected: blocked.
5. Submit delivered 10.000, accepted 6.000, rejected 4.000, note “4 damaged” → Expected: receipt saved; PO Partially Received.
6. Check the receipt line → Expected: delivered 10.000, accepted 6.000, rejected 4.000; receiver and time stored.

**Success factor checks**
- [ ] SF-01 receipt saved only after valid equality; PO Partially Received.
- [ ] SF-02 accepted 6.000, rejected 4.000, outstanding 4.000.
- [ ] SF-03 usable 6.000; damaged/hold 0.000; rejected not in stock.
- [ ] SF-04 N/A.
- [ ] SF-05 average 100.0000 on 6.000.
- [ ] SF-06 receipt and PO status rows correct.
- [ ] SF-07 receipt audit exists; invalid submits blocked at validation.
- [ ] SF-08 purchasing notified; no email.
- [ ] SF-09 connector D flags; no second stock.
- [ ] SF-10 one movement per accepted receipt line.
- [ ] SF-11 rejected 4.000 is not in any balance.
- [ ] SF-12 failed receipt leaves no header, line, or movement.

---

### QA-SR-03 — Check against outstanding; rejected stays outstanding

| Field | Value |
|---|---|
| BR-IDs | BR-SR-04, 09 |
| Flow branch | SR-D3 outstanding; SR-D7 partial/closed |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A placed PO for 10.000. First receipt: delivered 4.000, accepted 2.000, rejected 2.000.

**Steps**
1. Check the PO line → Expected: accepted 2.000; outstanding 8.000 (ordered 10 − cancelled 0 − accepted 2).
2. Try a second receipt of 9.000 → Expected: blocked; only 8.000 outstanding.
3. Receive 8.000 accepted → Expected: PO Closed; outstanding 0.000.
4. Check stock → Expected: usable 10.000 total; the rejected 2.000 never entered.
5. Check status after the first receipt → Expected: Partially Received, not Closed.

**Success factor checks**
- [ ] SF-01 Partially Received → Closed.
- [ ] SF-02 accepted 10.000 total; rejected 2.000 stays on the receipt line; outstanding 0.000 at the end.
- [ ] SF-03 usable 10.000; damaged/hold 0.000.
- [ ] SF-04 N/A.
- [ ] SF-05 average from the accepted quantities at PO price.
- [ ] SF-06 PO status changes recorded.
- [ ] SF-07 receipt and status audits exist.
- [ ] SF-08 purchasing notified of partial/closed; no email.
- [ ] SF-09 connector D flags; no stock repost.
- [ ] SF-10 one movement per accepted line.
- [ ] SF-11 rejected quantity remains outstanding until replaced/cancelled; it is not silently removed.
- [ ] SF-12 failed over-receipt leaves the PO unchanged.

---

### QA-SR-04 — Accepted posts once at PO price; rejected never

| Field | Value |
|---|---|
| BR-IDs | BR-SR-05; BR-IN-02, 05, 40; BR-GN-01 |
| Flow branch | SR-D2 accepted > 0 → stock; SR-T1 |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A placed PO for 10.000 at 100.00; usable 0.000.

**Steps**
1. Receive 10.000: accepted 6.000, rejected 4.000 → Expected: one supplier receipt movement +6.000 at 100.00.
2. Check stock → Expected: usable 6.000; damaged/hold 0.000.
3. Inspect the movement → Expected: event key `supplier_receipt:<receiptLineId>`; one row.
4. Try to post the same receipt line again through the service → Expected: blocked “already posted”.
5. Check the rejected quantity → Expected: on the receipt line only; no movement.

**Success factor checks**
- [ ] SF-01 PO Partially Received.
- [ ] SF-02 accepted 6.000, rejected 4.000.
- [ ] SF-03 usable 6.000; available 6.000.
- [ ] SF-04 N/A.
- [ ] SF-05 average 100.0000; value 600.00.
- [ ] SF-06 receipt status correct.
- [ ] SF-07 receipt audit exists; duplicate blocked.
- [ ] SF-08 purchasing notified; no email.
- [ ] SF-09 connector D flag only.
- [ ] SF-10 one event per receipt line; duplicate refused.
- [ ] SF-11 rejected quantity is never in usable/damaged/hold.
- [ ] SF-12 failed receipt leaves no partial movement.

---

### QA-SR-05 — Excess over balance blocked; SDR records it

| Field | Value |
|---|---|
| BR-IDs | BR-SR-06, 04; BR-GN-03 |
| Flow branch | SR-D3 excess → blocked → SDR |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A placed PO for 10.000; 4.000 already accepted; 6.000 outstanding.

**Steps**
1. Try to receive 7.000 → Expected: blocked; only 6.000 outstanding; message says record the excess in an SDR.
2. Create an SDR by hand for 1.000 excess with problem “Supplier delivered one extra” → Expected: SDR Open; no stock posted.
3. Check stock → Expected: unchanged; excess not in usable/damaged/hold.
4. Check the SDR list at `/delivery/sdr` → Expected: report visible to the Custodian and Purchasing Staff; no stock posted.

**Success factor checks**
- [ ] SF-01 PO status unchanged by the blocked receipt.
- [ ] SF-02 accepted 4.000; outstanding 6.000.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 N/A.
- [ ] SF-07 blocked receipt and manual SDR audits exist.
- [ ] SF-08 purchasing notified; no email.
- [ ] SF-09 no connector movement.
- [ ] SF-10 no receipt movement for the excess.
- [ ] SF-11 excess is not automatically added to stock.
- [ ] SF-12 failed receipt leaves no receipt or stock change.

---

### QA-SR-06 — SDR Open → Agreed → Resolved; credited not re-reported

| Field | Value |
|---|---|
| BR-IDs | BR-SR-07; BR-GN-03, 04 |
| Flow branch | SR-D5 SDR; SR-T1 |
| Actor / role | CUST-LIZA; PUR-CARLA |
| Status | Built (must pass) |

**Preconditions**
- An auto-opened SDR for 4.000 rejected on a receipt. Open `/delivery/sdr` as CUST-LIZA.

**Steps**
1. Check the SDR → Expected: Open; problem and affected 4.000.
2. CUST-LIZA edits the problem while Open → Expected: allowed; audited.
3. PUR-CARLA agrees a credit for 4.000 → Expected: Agreed; commitment recorded.
4. CUST-LIZA resolves with a note → Expected: Resolved; credit changes no PO quantity.
5. Receive a follow-up delivery that is short → Expected: credited quantity is not reported short again.

**Success factor checks**
- [ ] SF-01 SDR Open → Agreed → Resolved.
- [ ] SF-02 affected/committed quantities correct.
- [ ] SF-03 no stock change from the SDR itself.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change from a credit.
- [ ] SF-06 SDR stores problem, affected qty, resolution, timestamps.
- [ ] SF-07 create/update/agree/resolve audits exist.
- [ ] SF-08 purchasing/custodian notifications correct; no email.
- [ ] SF-09 no connector stock movement.
- [ ] SF-10 one SDR per line/problem where applicable.
- [ ] SF-11 status cannot skip Open → Resolved.
- [ ] SF-12 failed agree/resolve leaves the SDR Open/Agreed.

**Limit:** none; the SDR screen covers the manual lifecycle. Service tests remain the backend evidence.

---

### QA-SR-07 — Commitment replace/credit/cancel; oldest-first; G

| Field | Value |
|---|---|
| BR-IDs | BR-SR-08; BR-PU-11 |
| Flow branch | SR-D6 agreed action; connector G |
| Actor / role | PUR-CARLA; CUST-LIZA; ACCT-PAOLO |
| Status | Built (must pass) |

**Preconditions**
- Two SDRs on the same PO line: replacement 2.000 and replacement 3.000, opened oldest-first. A third SDR for cancel.

**Steps**
1. Agree replacement 2.000 with expected date → Expected: commitment recorded; SDR Agreed.
2. Receive 2.000 accepted → Expected: oldest commitment resolved; second still Agreed.
3. Receive 3.000 accepted → Expected: second resolved; SDR Resolved.
4. Agree a cancel commitment on another SDR → Expected: Accounting notified; no PO quantity change yet.
5. ACCT-PAOLO opens the PO in Accounting review → Expected: a supplier cancellation banner shows the SDR number, item, affected and committed quantities, problem, expected date, and commitment status.
6. Use the cancellation form → Expected: the reason is prefilled from the SDR and remains editable and required; submitting cancels the PO balance; the SDR can resolve; connector G.
7. Try to submit an empty or short reason → Expected: refused; no PO quantity change.
8. Try to resolve a replacement before delivery → Expected: blocked “replacement still due”.

**Success factor checks**
- [ ] SF-01 SDR statuses move Open → Agreed → Resolved.
- [ ] SF-02 committed quantities ≤ affected; accepted quantities resolve oldest-first.
- [ ] SF-03 stock changes only on actual accepted receipts.
- [ ] SF-04 N/A.
- [ ] SF-05 receipts set value; credits/cancels do not.
- [ ] SF-06 commitment records qty, expected date, action.
- [ ] SF-07 commit/resolve/cancel audits exist.
- [ ] SF-08 purchasing/accounting notifications correct; no email.
- [ ] SF-09 connector G reopens demand; Accounting review shows the SDR context; no stock.
- [ ] SF-10 one commitment per SDR.
- [ ] SF-11 replacement cannot be resolved before goods arrive or line is empty; credit changes no PO quantity.
- [ ] SF-12 failed resolve leaves the commitment and SDR unchanged.

**Limit:** the Accounting review shows the SDR context, but this page does not change the SDR status. Resolve remains on `/delivery/sdr` once nothing is left on the PO line.

---

### QA-SR-08 — PO Partially Received then Closed

| Field | Value |
|---|---|
| BR-IDs | BR-SR-09 |
| Flow branch | SR-D7 all received/cancelled |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- A placed PO with two lines: A 10.000, B 5.000.

**Steps**
1. Receive A 4.000 accepted → Expected: Partially Received.
2. Receive B 5.000 accepted → Expected: still Partially Received (A outstanding).
3. Receive A 6.000 accepted → Expected: Closed.
4. Create a new placed PO and receive 0.000 accepted, 5.000 rejected → Expected: status unchanged; no stock.
5. Cancel the remaining balance on a partially received PO → Expected: Closed if any accepted, otherwise Cancelled.

**Success factor checks**
- [ ] SF-01 Partially Received until every line is fully received or cancelled.
- [ ] SF-02 outstanding quantities correct per line.
- [ ] SF-03 accepted quantities only in stock.
- [ ] SF-04 N/A.
- [ ] SF-05 value only from accepted quantities.
- [ ] SF-06 PO status changes recorded.
- [ ] SF-07 receipt/close audits exist.
- [ ] SF-08 purchasing notified at partial/closed; no email.
- [ ] SF-09 no connector stock movement.
- [ ] SF-10 one status transition per receipt.
- [ ] SF-11 a fully rejected delivery leaves the PO status unchanged.
- [ ] SF-12 failed receipt leaves the PO status.

---

### QA-SR-09 — Connector D flags waiting requests; no repost

| Field | Value |
|---|---|
| BR-IDs | BR-SR-10; BR-IN-05; BR-RQ-12 |
| Flow branch | SR-C-D accepted receipt → flag |
| Actor / role | CUST-LIZA |
| Status | Built (must pass) |

**Preconditions**
- An RF is Awaiting Stock for an item on a placed PO. No stock for that item yet.

**Steps**
1. Receive 5.000 accepted against the PO → Expected: usable +5.000; RF still Awaiting Stock.
2. Check the custodian notification → Expected: “Stock arrived for request #X; check it again and reserve”.
3. Check the RF → Expected: no automatic reservation, status, or fulfilment.
4. Check stock movements → Expected: one receipt movement; no second inflow from connector D.
5. CUST-LIZA reserves 5.000 → Expected: status moves as the reservation rules allow.

**Success factor checks**
- [ ] SF-01 RF remains Awaiting Stock until the custodian reserves.
- [ ] SF-02 received/accepted quantities correct; no automatic line change.
- [ ] SF-03 usable +5.000 once.
- [ ] SF-04 N/A.
- [ ] SF-05 average/value from the receipt once.
- [ ] SF-06 no status history from connector D.
- [ ] SF-07 receipt audit includes the flagged request IDs.
- [ ] SF-08 custodian notified; no email.
- [ ] SF-09 connector D is a flag only; no stock moved.
- [ ] SF-10 one receipt movement; no duplicate event key.
- [ ] SF-11 connector D does not fulfill or reserve the request.
- [ ] SF-12 failed receipt leaves no flag or stock.

---

### QA-SR-10 — Supplier return reverses stock and value

| Field | Value |
|---|---|
| BR-IDs | BR-SR-12; BR-IN-40, 41 |
| Flow branch | IN-E13 supplier return |
| Actor / role | CUST-LIZA / service-level |
| Status | Built (service-level; UI blocked) |

**Preconditions**
- 10.000 received at 100.00; usable 10.000; average 100.0000; no reservations.

**Steps**
1. Return 4.000 from the receipt line with reason → Expected: usable 6.000; value 600.00; average 100.0000.
2. Check the movement → Expected: `supplier_return`, −4.000, unit cost 100.00, linked to the receipt line.
3. Return 7.000 more → Expected: blocked; only 6.000 posted/available.
4. Try to return goods rejected before posting → Expected: blocked; no value reversal.
5. Check the original receipt → Expected: unchanged; accepted 10.000 remains in history.

**Success factor checks**
- [ ] SF-01 no status change.
- [ ] SF-02 returned 4.000; accepted history unchanged.
- [ ] SF-03 usable 10.000 → 6.000; available 6.000.
- [ ] SF-04 N/A.
- [ ] SF-05 value and average reversed at the receipt cost.
- [ ] SF-06 N/A.
- [ ] SF-07 N/A — `returnToSupplier` writes a movement but no application audit and has no caller; record as a service-level gap.
- [ ] SF-08 no email.
- [ ] SF-09 no connector.
- [ ] SF-10 `supplier_return:<sourceRef>` posts once.
- [ ] SF-11 return ≤ posted and ≤ available; reserved stock protected.
- [ ] SF-12 failed return leaves stock and value unchanged.

**Limit:** no UI/action; manual blocked (C17).

---

### QA-SR-11 — A document attachment belongs to one record

| Field | Value |
|---|---|
| BR-IDs | BR-SR-11; BR-GN-06 |
| Flow branch | Attachment target |
| Actor / role | CUST-LIZA; PUR-CARLA |
| Status | Planned (pending) |

**Preconditions**
- A posted supplier receipt and an SDR.

**Steps**
1. Upload a DR image to the supplier receipt → Expected per proposal: stored and linked to that receipt only.
2. Upload an invoice to the PO → Expected: linked to the PO only.
3. Try to link one file to two records → Expected: blocked by the one-target constraint.
4. Download the attachment → Expected: authorized users only.

**Success factor checks**
- [ ] SF-01 attachment target fields correct.
- [ ] SF-02 no quantity changes.
- [ ] SF-03 no stock change.
- [ ] SF-04 N/A.
- [ ] SF-05 no value change.
- [ ] SF-06 upload record has who/when.
- [ ] SF-07 upload audit exists.
- [ ] SF-08 no email.
- [ ] SF-09 no connector.
- [ ] SF-10 one attachment row per file target.
- [ ] SF-11 exactly one target is set; no orphan multi-link.
- [ ] SF-12 failed upload leaves no attachment row.

**Current code:** service/action only; no screen. Planned (C20).

---

### QA-SR-12 — Concurrent receipts and cancel-vs-receive

| Field | Value |
|---|---|
| BR-IDs | BR-SR-04, 07, 09; BR-PU-11; BR-GN-01, 04 |
| Flow branch | SR-D3/SR-D7 concurrent |
| Actor / role | CUST-LIZA in two sessions; ACCT-PAOLO |
| Status | Built (must pass) |

**Preconditions**
- One placed PO for 10.000; two browser sessions.

**Steps**
1. Submit two receipts of 10.000 at the same time → Expected: one succeeds; the other is blocked because the balance is no longer outstanding.
2. Check stock → Expected: one 10.000 inflow only.
3. On a partially received PO, start a receipt and cancel the balance at the same time → Expected: one wins; the other sees the updated status/balance; no negative outstanding.
4. Check the SDRs → Expected: no duplicate SDR for the same rejected line while one is unresolved.
5. Check notifications → Expected: no duplicate purchasing notices; no email.

**Success factor checks**
- [ ] SF-01 PO status reflects the winning event.
- [ ] SF-02 accepted quantities do not exceed ordered/cancelled balance.
- [ ] SF-03 no double stock inflow.
- [ ] SF-04 N/A.
- [ ] SF-05 value matches the single accepted receipt.
- [ ] SF-06 status changes are single and ordered.
- [ ] SF-07 losing/blocked attempts audited.
- [ ] SF-08 notifications are not duplicated; no email.
- [ ] SF-09 no connector stock movement.
- [ ] SF-10 one event key per receipt line; no duplicate.
- [ ] SF-11 no over-receipt and no negative outstanding.
- [ ] SF-12 losing transaction leaves no receipt or movement.

---

## 5. Module exit criteria

- [ ] Every Built PU and SR scenario passes; service-only checks use the stated method.
- [ ] Connectors B, D, E, and G have evidence.
- [ ] SDR/commitment screen and backend are proven.
- [ ] Planned reorder PR, supplier maintenance, attachments, and supplier return are recorded, not failed.
- [ ] C4, C13, C17, C18, and C20 are referenced; C21 is recorded as resolved.
- [ ] Demand-review quantities, notification routing, SDR context, and PR cancellation are proven.
- [ ] All PU and SR BR-IDs are covered in [TRACEABILITY.md](TRACEABILITY.md).
