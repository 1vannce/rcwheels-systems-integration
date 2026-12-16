# RCWheels user guide

How to use the RCWheels Business Management System, one role at a time. It covers
the four modules in the prototype: Requisition, Inventory, Purchasing, and
Delivery/Receiving. Words follow [GLOSSARY.md](../GLOSSARY.md).

All data in the app is fictional. The seeded accounts are listed in
[NAVIGATION.md](NAVIGATION.md#seeded-accounts).

## Signing in

1. Open the app and go to `/login`.
2. Enter your email and password, then press **Sign in**.
3. You land on your **Dashboard**. It shows the counts and queues that matter for
   your role, with **View all** links to the full screens.

The sidebar only lists the screens your role can open. If you open another
role's page or action, the app blocks it on the server and records the attempt in
the audit log. On a phone, open the sidebar with the panel button at the top left.

## Screens every role has

| Screen | What it is for |
| --- | --- |
| Dashboard | Your role's KPIs, action panels, and recent requests |
| Notifications | Alerts sent to you, such as a request waiting for your approval or a low-stock alert |
| Forms | Every form you can see (RF, AR, PR, PO, RDR, SDR), with its reference number |
| Exceptions | Open problems: discrepancies, rejected items, and late deliveries |
| In flight | Requests that are still moving through the process |

## How a request moves

```text
Requester        Approver         Inventory Custodian            Inventory Manager   Custodian    Requester           Approver
New RF  ───────▶ Approve ───────▶ Check stock, reserve, AR ────▶ Set For Delivery ─▶ Dispatch ──▶ Sign AR ──────────▶ Mark fulfilled
                                   │ not enough stock
                                   ▼
                                  Purchase request ─▶ Purchasing PO ─▶ Accounting approval ─▶ Place order ─▶ Supplier receiving
```

Stock is only reserved after approval, and only deducted once, when the items are
dispatched.

## Requester (authorized employee or mechanic)

**Make a requisition (RF)**

1. Open **New requisition**. The RF number, date, your name, and delivery location
   fill in by themselves.
2. If the request is for a mechanic, pick them under **For mechanic**.
3. Tick **Mark as urgent** only when the items are needed right away. Urgent
   requests go to the top of the approver's queue but skip no steps.
4. Set the **Delivery date** and write the **Purpose**.
5. Under **Items**, pick each item and enter a quantity. The available stock shows
   under each item. Use **Add item** for more lines.
6. Press **Submit RF**. It goes to your assigned approver.

**Track and correct requests**

- **My requests** lists your RFs and their status. Open an RF number to see its
  items, history, and related forms.
- If an RF is rejected, the reason shows on the RF. Correct it and submit again.
  The earlier decision stays in the history.

**Accept delivered items**

1. Open **Acceptance and AR signing** when items arrive.
2. Check each line. Accept what is correct and reject what is wrong or damaged,
   with a reason.
3. Press **Sign acknowledgement receipt**. Rejected items create a request
   discrepancy report (RDR) and go back for inspection. Follow it under
   **Requester discrepancies**.

## Requisition approver

1. Open **Approval queue**. Urgent RFs are at the top.
2. Press **Review** on an RF. You see the stock check before you decide.
3. Press **Approve request** (you may approve less than requested), or **Reject
   request** with a reason.
4. After the requester signs the AR, open the RF and press **Mark fulfilled**.
5. If part of a request is no longer needed, press **Cancel remaining balance** on
   the RF page. This does not cancel any purchase order.
6. On an RDR, decide whether the items are replaced or cancelled.

Other screens: **Rejected reviews**, **All requisitions**, and **Completed
request**.

## Inventory Custodian

**Issue stock for approved requests**

1. **Issue queue**: press **Check stock** on an RF, then **Reserve stock**.
   - If there is not enough stock, the RF waits for stock. Raise a purchase
     request with **Create purchase request** for the uncovered quantity only.
2. **AR preparation**: press **Prepare AR**, enter the **Delivery personnel** and
   the quantity to send for each line, then press **Prepare acknowledgement
   receipt**. You may send less now; the rest stays open for a later dispatch.
3. Wait for the Inventory Manager to set the AR For Delivery.
4. **Dispatch**: press **Dispatch**, check the lines, then press **Dispatch
   items**. This is the moment stock is deducted.

**Keep stock correct**

- **Items**: add items with **Add item** and open an item code to see its stock
  and every movement.
- **Adjustments**: record a counted difference. The Inventory Manager approves it
  before stock changes.
- **Sales deductions**: post a sales line with **Deduct stock**. The same sales
  line cannot be posted twice.
- **Low-stock review**: items at or below their reorder point, with any open PO
  or PR already covering them. Use **Create reorder purchase requisition** only
  when nothing covers the item yet.

**Receive goods**

- **Receiving queue**: placed POs waiting for delivery. Open one to inspect it.
- On the receive screen, enter what arrived and what you accept per line, then
  press **Record delivery**. A rejected quantity needs an inspection note. Only
  accepted quantities go into stock. The rest stays outstanding on the PO.
- The supplier receipt (SR) opens after recording. Press **Sign receipt** to
  record that you inspected the delivery. Signing changes no stock.
- **Supplier discrepancies**: record a supplier discrepancy report (SDR) with
  **Record report** for short, wrong, or damaged deliveries.
- **Return inspection**: inspect returned items as usable, damaged, or
  uncertain, then press **Receive return**. Each return goes to the right balance
  once.

## Inventory Control or Monitoring Manager

- **Delivery gate**: press **Review for delivery**, check the AR, then press
  **Set For Delivery**. The Custodian can only dispatch after this.
- **Adjustments**: approve or reject the Custodian's counted differences.
- **Items** and **Low-stock review**: watch stock. Keep reorder points current on
  an item's page with **Save reorder point**.

## Purchasing Staff

1. **Suppliers**: add or edit suppliers with **Add supplier** and **Save
   supplier**. Each supplier shows computed evaluation metrics.
2. **PR queue**: open a purchase request. Record supplier quotes with **Record
   quote** and compare the latest offer from each supplier.
3. Press **Prepare PO** on a quote (or on the PR in the queue), then press
   **Create purchase order**. A quote you start from is saved with the PO. The
   new PO opens, and it goes to Accounting for approval.
4. If Accounting returns it for revision, edit it and press **Save new
   version**. It goes back to Accounting.
5. After approval, place the order with the supplier by phone or message, then
   press **Place purchase order**.
6. **PO follow-up**: track open orders and deliveries that are still
   outstanding.
7. On an SDR (**Supplier discrepancies**), agree the action with the supplier and
   press **Record supplier commitment**.

A dead PR that is no longer needed can be cancelled with **Cancel PR**. This does
not change the RF, any PO, or stock.

## Accounting Associate

1. **Accounting review**: open a PO. You see the source quote and the latest
   offers from other suppliers.
2. Fill in the **Budget decision note** and press **Approve purchase order**, or
   press **Return for revision** with a reason. You cannot approve a PO you
   prepared yourself.
3. **PO follow-up**: authorize cancelling a PO balance when the rest will not
   arrive. If the requisition still needs the items, the purchase request reopens
   in the Purchasing queue.

## Delivery or Operations personnel

- **Internal delivery queue**: ARs that are dispatched and need to be delivered.
- **Receiving queue**: view incoming supplier deliveries (inspection is done by
  the Custodian).
- Help the requester sign the AR on delivery, and bring rejected items back for
  return inspection.

## System administrator

- **Users** (`/admin/users`): create accounts with **Create account**, change
  roles, assign each requester's approver, reset passwords, and activate or
  deactivate accounts.

## Printing forms

RF, AR, PR, PO, RDR, SDR, and return forms each have a print page. Use the print
button on the form's page (for example **Print request** on an RF), then your
browser's print dialog.

## Common questions

- **Why can't I see a screen?** Your role does not have it. Ask the system
  administrator if your role is wrong.
- **Why is stock lower than the shelf count?** Available stock is usable stock
  minus stock reserved for approved requests.
- **I made a mistake on a posted record.** Records are not edited or deleted.
  Corrections are made with a linked reversal or a new version, so the history
  stays complete.
