# RCWheels demo script

A 12 to 15 minute walkthrough of the main flows, using the seeded fictional
accounts. It follows the end-to-end scenarios in [PLAN.md](PLAN.md#9-testing)
section 9. Button names match the app. For each role, see
[USER_GUIDE.md](USER_GUIDE.md).

## Before the demo

- [ ] Run `npm run db:seed` on the demo database so the accounts, 15 items, and 4
      suppliers exist. Re-running it resets every seeded password.
- [ ] Open one browser profile (or private window) per role you will switch to,
      and sign in ahead of time: requester, approver, custodian, inventory
      manager, purchasing, and accounting.
- [ ] Check `/api/health` returns 200 on the deployed site.
- [ ] Keep [TEST_SCENARIOS.md](TEST_SCENARIOS.md) open for any follow-up question.

| Role | Account | Name |
| --- | --- | --- |
| Requester | `requester@rcwheels.test` | Rosa Villareal |
| Requisition approver | `approver@rcwheels.test` | Marites Lim |
| Inventory Custodian | `custodian@rcwheels.test` | Liza Cabrera |
| Inventory Manager | `invmanager@rcwheels.test` | Nestor Uy |
| Purchasing Staff | `purchasing@rcwheels.test` | Carla Mendez |
| Accounting Associate | `accounting@rcwheels.test` | Paolo Sy |
| System administrator | `admin@rcwheels.test` | Grace Tan |

## 1. Opening (1 minute)

Say: RCWheels used paper requisition forms, logbooks, and Excel, so the same data
was typed many times and records disagreed. This system keeps one stock ledger
and moves each request through Requisition, Inventory, Purchasing, and
Delivery/Receiving, with every step recorded.

Show the **Dashboard** as the custodian: each role sees only its own work.

## 2. Request in stock, fully accepted (scenario 1, 4 minutes)

1. **Requester**, **New requisition**: pick `VALVE-TR413 Tire valve`, quantity 2,
   purpose "Wheel balancing, Bay 2". Point out the available stock under the
   item. Press **Submit RF** and note the RF number.
2. **Approver**, **Approval queue**: press **Review**. Point out the stock check.
   Press **Approve request**.
3. **Custodian**, **Issue queue**: **Check stock**, then **Reserve stock**. Open
   the item to show that available stock dropped by 2, but stock on hand did not.
4. **Custodian**, **AR preparation**: **Prepare AR**, delivery personnel "Arnel
   Bacus", then **Prepare acknowledgement receipt**.
5. **Inventory Manager**, **Delivery gate**: **Review for delivery**, then **Set
   For Delivery**.
6. **Custodian**, **Dispatch**: **Dispatch**, then **Dispatch items**. Say: this
   is the only moment stock is deducted, and only once.
7. **Requester**, **Acceptance and AR signing**: press **Sign acknowledgement
   receipt**.
8. **Approver**: open the RF and press **Mark fulfilled**. Show the history on the
   RF page: every step, who did it, and when.

## 3. Stock shortage and purchasing (scenarios 4 to 6, 5 minutes)

1. **Requester**: submit an RF for more `BRAKE-PAD-FR` than is in stock (the seed
   has 4). **Approver** approves it.
2. **Custodian**, **Issue queue**: **Check stock** shows the shortage. Reserve
   what is there, then **Create purchase request** for the uncovered quantity
   only.
3. **Purchasing**, **PR queue**: open the PR and use **Record quote** for two suppliers,
   and compare them. Press **Prepare PO** on the cheaper quote, then **Create
   purchase order**. The new PO opens and goes to Accounting.
4. **Accounting**, **Accounting review**: show the source quote and the competing
   offer. Press **Return for revision** with a reason (scenario 6).
5. **Purchasing**: change the PO and press **Save new version**. It goes back to
   Accounting. **Accounting** fills in the **Budget decision note** and presses
   **Approve purchase order**. **Purchasing** presses **Place purchase order**.
6. **Custodian**, **Receiving queue**: open the PO. Accept only part of the
   delivery (a rejected quantity needs an inspection note), then **Record
   delivery** (scenario 5). The supplier receipt opens; press **Sign receipt**.
   Show the outstanding balance on the PO and that the RF can now reserve the
   received stock.

## 4. Controls (2 minutes)

- **Wrong role** (scenario 12): as the requester, open `/purchasing/orders`. The
  app sends you to the forbidden page, and the attempt is recorded in the audit
  log.
- **No self-approval**: an approver cannot approve their own RF, and Accounting
  cannot approve a PO they prepared.
- **Low stock** (scenario 9): as the custodian, open **Low-stock review**. Items at
  or below their reorder point show the PO or PR already covering them, so no
  duplicate order is made.
- **Sales deductions** (scenario 10): posting the same sales line twice is
  refused.

## 5. Closing (1 minute)

Say: every business event saves the record, the stock movement, the status
history, the audit log, and the notifications together, or none of them. History
is never edited; corrections are new linked records. Show **Forms** to finish:
every RF, AR, PR, PO, RDR, and SDR in one register, each printable.

## If something goes wrong

- A page is slow on first load: the hosted database may be waking up. Reload once.
- A button is missing: check you are signed in as the right role.
- Keep a short screen recording of the full run as a backup.
