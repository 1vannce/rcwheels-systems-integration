# Demo data cleanup

Before the final checking demo, the hosted database must hold only the System Administrator account. The presenters then enter every other account, item, supplier, RF, and PO live, following the steps in the "4. Test Data" tab of the Google Doc "Final Checking - SIA 1".

## When and who

- Run it tonight, or later only when Ivan says so. The team may still be testing with the current data.
- Ivan, or the teammate Ivan names, runs it. An AI agent or script never runs it.
- It cannot be undone. Nothing in it changes the schema, so no migration is needed afterwards.

## What it keeps and removes

| Kept | Removed |
| --- | --- |
| The `roles` table | Every other user row, and its Supabase Auth account |
| The one System Administrator user row and its Supabase Auth account | All items, stock balances, movements, reservations, and Stock Adjustments |
| The schema and the `documents` storage bucket | All RFs, ARs, Dispatches, RDRs, Returns, Purchase Requisitions, Supplier Quotes, POs, Supplier Receipts, SDRs, and suppliers |
| | All notifications, document attachments, and audit log rows, and the files in the `documents` bucket |

The cleanup also resets the ID sequences, so the first RF of the demo shows as `RF-YYYYMM-001` and the first PO as `PO-0001`.

## Steps

Run steps 1 to 3 in the Supabase dashboard, SQL Editor, for the hosted project. Run each step on its own.

### 1. Check the System Administrator account

```sql
select u.user_id, u.full_name, u.email, u.auth_user_id
from public.users u
join public.roles r on r.role_id = u.role_id
where r.role_name = 'system_administrator';
```

Expect exactly one row. Write down its email. If there are none, or more than one, stop and tell Ivan.

### 2. Remove the app data

```sql
begin;

do $$
begin
  if (
    select count(*)
    from public.users u
    join public.roles r on r.role_id = u.role_id
    where r.role_name = 'system_administrator'
  ) <> 1 then
    raise exception 'Expected exactly one System Administrator account';
  end if;
end $$;

truncate table
  public.audit_log,
  public.notifications,
  public.document_attachments,
  public.return_lines,
  public.returns,
  public.internal_discrepancies,
  public.acknowledgement_receipts,
  public.dispatch_lines,
  public.dispatches,
  public.supplier_commitments,
  public.supplier_discrepancies,
  public.supplier_receipt_lines,
  public.supplier_receipts,
  public.purchase_order_revisions,
  public.purchase_order_lines,
  public.purchase_orders,
  public.supplier_quote_lines,
  public.supplier_quotes,
  public.purchase_requisition_lines,
  public.purchase_requisitions,
  public.suppliers,
  public.stock_reservations,
  public.stock_adjustments,
  public.stock_movements,
  public.stock_balances,
  public.items,
  public.requisition_status_history,
  public.requisition_lines,
  public.requisitions
restart identity;

update public.users
set approver_id = null
where role_id = (select role_id from public.roles where role_name = 'system_administrator');

delete from public.users
where role_id <> (select role_id from public.roles where role_name = 'system_administrator');

commit;
```

If any statement fails, the transaction rolls back and nothing changes. Tell Ivan the error.

### 3. Remove the other sign-in accounts

```sql
delete from auth.users
where id not in (select auth_user_id from public.users);
```

This removes every Supabase Auth account that no longer has a user row, so the demo can create the same emails again. If the SQL Editor refuses it, delete those accounts in Authentication, then Users, and keep only the email from step 1.

### 4. Empty the file bucket

In the dashboard, open Storage, then the `documents` bucket. Select every folder and file, and delete them. Use the dashboard rather than SQL, so the stored files are removed and not only their records.

### 5. Check the result

```sql
select
  (select count(*) from public.users) as app_users,
  (select count(*) from auth.users) as auth_users,
  (select count(*) from public.roles) as roles,
  (select count(*) from public.items) as items,
  (select count(*) from public.requisitions) as requisitions,
  (select count(*) from public.purchase_orders) as purchase_orders,
  (select count(*) from public.audit_log) as audit_log;
```

Expect `app_users` 1, `auth_users` 1, `roles` 8, and 0 for the rest. Then sign in to the app with the System Administrator email from step 1. Open Users: it lists only that account. Open Items: the list is empty.

## After the cleanup

- Do not run `npm run db:seed`. It adds back the 11 sample accounts, the items, and the suppliers.
- Do not test on the hosted project before the demo. Any RF or PO made now takes the first numbers that the demo steps expect.
