# Phase delivery checklist

This checklist is based on `docs/PLAN.md` section 8. Check items only when
the implementation and its phase exit criterion are verified.

## Phase 0 - Prepare

- [x] Assign phase owners
- [x] Agree on the code structure and git workflow
- [x] Confirm the repository, Supabase project, and Vercel project
- [x] Verify the empty app runs locally and on Vercel

## Phase 1 - Foundation

- [x] Complete schema and migrations
- [x] Complete login and role handling
- [x] Complete the app layout and role-based screens
- [x] Add audit log, notifications, and document attachments
- [x] Add fictional seed data
- [x] Verify each seeded role can log in and see only its own screens

## Phase 2 - Inventory core

- [x] Implement items and stock balances
- [x] Implement stock events as domain functions
- [x] Implement approved adjustments and sales deductions
- [x] Add the incomplete-balance flag and physical-verification guard
- [x] Pass unit tests for every stock event, including duplicate and simultaneous posting

## Phase 3 - Requisition and issue

- [x] Implement RF creation, validation, and urgency
- [x] Implement approval, rejection, and resubmission
- [x] Implement stock checks and reservations
- [x] Implement Connector A
- [x] Implement partial issue and AR preparation
- [x] Implement dispatch
- [x] Verify an approved in-stock request reaches dispatch with stock deducted once

Issues:

- [x] #30 - [Dispatch issued stock through Connector A](https://github.com/1vannce/rcwheels-systems-integration/issues/30)
- [x] #31 - [Prepare partial issues and acknowledgement receipts](https://github.com/1vannce/rcwheels-systems-integration/issues/31)

## Phase 4 - Internal delivery

- [x] Implement Connector C and internal delivery handoff
- [x] Implement delivery inspection and signed AR
- [x] Implement partial acceptance and RDR
- [x] Implement returns and inspection results
- [x] Implement replacement or cancellation and Connector F
- [x] Verify scenarios 1-3 pass (2026-12-08: run on the deployed site with RF-202612-017, 018, and 019; they also pass in `internal-delivery.service.test.ts` against a local test database)

## Phase 5 - Purchasing

- [x] Implement Connector B and uncovered-shortfall calculation
- [x] Implement shortage PR creation
- [x] Implement supplier create/edit and evaluation
- [x] Implement PO creation and Accounting review
- [x] Implement the PO revision loop and placement
- [x] Implement Connector E
- [x] Verify a shortage produces one approved PO with no duplicate demand
- [x] Implement the Accounting review detail and required budget reason
- [x] Implement Accounting open PO follow-up
- [x] Implement Accounting-authorized PO balance cancellation and connector G
- [x] Implement supplier quote recording, comparison, and delivery fees
- [x] Implement PO pre-fill from a selected quote and source-quote persistence
- [x] Implement Accounting’s source-quote and competing-offer comparison

Phase 5 implementation is complete: supplier create/edit and computed evaluation
metrics live at `/purchasing/suppliers`; supplier quotes and the comparison
workspace live at `/purchasing/requisitions/[purchaseRequisitionId]`; the PO
editor pre-fills from a quote and freezes the source quote in the version
snapshot; and Accounting sees the source quote plus latest offers in the PO
review. The accounting and Connector G DB-backed tests pass against local
PostgreSQL 18; deployed QA is still pending. Migrations `0007` to `0009` were
applied to the hosted database on 2026-12-08.

## Phase 6 - Supplier receiving

- [x] Implement inspection against PO balances
- [x] Implement partial acceptance and single stock posting
- [x] Build the Supplier Receiving queue and receive screen (inspection is Inventory Custodian only; Delivery Operations views the queue)
- [x] Implement Connector D and SDR
- [x] Implement follow-up deliveries and cancellation
- [x] Implement Connector G (2026-12-02: demand-review quantities, notification routing, SDR cancellation context, and manual PR cancellation are built and tested locally; deployed QA pending)
- [x] Verify scenarios 4-7 pass (2026-11-27: `supplier-discrepancy.service.test.ts` and `supplier-receiving.service.test.ts` pass against local PostgreSQL 18; not yet run on the deployed site)
- [ ] Verify the Connector G follow-up on the deployed site: QA-PU-06, QA-PU-11, QA-SR-07, and scenario 7

## Phase 7 - Visibility

- [x] Implement reorder alerts (2026-11-27, `feat/reorder-alert`: `checkReorder` runs after stock events that lower available stock and alerts the Custodian and Inventory Manager once per crossing, with open PO and PR coverage and no PR created; `reorder.service.test.ts` passes against local PostgreSQL 18, full suite 318 passed vs 308 on main)
- [x] Implement the low-stock review and reorder PR (2026-12-08, `feat/inventory-low-stock-reorder`: `/inventory/low-stock` lists items at or below their reorder point with open PO and PR coverage for the Custodian and Inventory Manager, and reorder notifications open it; the Custodian raises a one-item reorder PR with no requisition line, and a second open reorder PR for the same item is blocked on the server; `low-stock.service.test.ts` and `purchase-requisition.reorder.service.test.ts` pass against local PostgreSQL 18, full suite 521 passed vs 494 on main)
- [x] Implement the dashboard (2026-12-09: role dashboards are live at `/dashboard`; each role gets its own KPIs, action panels, and recent-request table from `dashboard-config.service.ts`)
- Linked-record timeline: built 2026-11-27, removed 2026-12-08 because the RF page and its status history cover it
- [ ] Verify scenario 9 and request tracing from the RF page (2026-12-09: scenario 9's rules pass locally in `reorder.service.test.ts`, `low-stock.service.test.ts`, and `purchase-requisition.reorder.service.test.ts`; the deployed-site scenario 9 run is still pending. 2026-12-17: the RF-page trace was clicked through locally on a fulfilled RF, whose Related forms table lists the RF and its signed AR; a shortage RF was then clicked through locally from shortage to supplier receipt, and its Related forms table lists the RF, PR, PO, SR, and SDR; only the deployed-site run is left)

## Phase 8 - Finish

- [ ] Run all end-to-end scenarios on the deployed site (2026-12-09: scenarios 1-3 passed on 2026-12-08; scenarios 4-12 still need a deployed run)
- [ ] Set up opening balances (the local seed posts the opening balance movement for every item; the deployed database still needs an opening-balance check)
- [ ] Fix discovered bugs (ongoing; recent fixes are PR #145, the pooler query timeout, and PR #148, the in-flight linked-request link)
- [x] Prepare the demo script (`docs/DEMO_SCRIPT.md`, 2026-12-17)
- [x] Write the user guide (`docs/USER_GUIDE.md`, 2026-12-17)
- [ ] Verify all section 9 scenarios pass on the deployed site (the remaining coverage is the same deployed run as above)

## Tracking notes

- Progress updated 2026-12-06 (Phase 5 supplier quotes): Purchasing records append-only supplier quotes with one delivery fee, compares the latest offer per supplier on the PR workspace, and opens the PO editor pre-filled from a quote. A PO version stores `source_quote_id` and freezes the quote and fee in its snapshot; Accounting sees the source quote plus the latest offers, with per-line deltas, on the PO review. The full purchasing DB suite is 212 passed against an isolated local PostgreSQL 18 database; lint and build pass. The corrected delivery-fee migration `0008_magical_maginty.sql` has not been applied to the hosted database, and the PR workspace and review comparison have not been clicked through in an authenticated browser.
- Progress updated 2026-11-11: foundation implementation and inventory-core implementation are present on `main`; phase exit criteria still need verification.
- Progress updated 2026-11-13: #7, #8, #9, #32, #33, and #34 are closed. The Phase 3 exit path (approve, reserve, prepare AR, dispatch, stock deducted once, second dispatch refused) passes in `requisition.service.test.ts` against a local PostgreSQL 18 test database. Partial issue now lets the reserved remainder be prepared and dispatched later. Connector A and dispatch stay open until #30 is compared with the merged code.
- Progress updated 2026-11-18 (Phase 5, branch `feat/purchasing-shortage-pr`): the Custodian can mark a fully out-of-stock request as Awaiting Stock, raise a shortage PR for the uncovered quantity, and Purchasing Staff have a PR queue at `/purchasing/requisitions`. Allocated outstanding PO quantity and open PRs are subtracted so the same demand is not requested twice. Still open: supplier management, PO creation and Accounting review, reorder PRs, and marking a PR covered when its PO is created.
- Progress updated 2026-11-18 (Phase 5, branch `feat/purchasing-purchase-orders`): Purchasing Staff can prepare a PO from a shortage PR, Accounting can approve or return the exact submitted version, a revision creates a new version and a fresh review, and an approved current version can be placed. Placing a PO records the order date, notifies Delivery Operations, and exposes it through the Supplier Receiving handoff without posting stock. A PR is marked covered only when committed PO quantity reaches every line; unapproved drafts reserve quantity but do not cover, and discarding a draft releases it. The full lifecycle and role boundaries pass in `purchase-order.lifecycle.test.ts` and `purchase-order.roles.test.ts` against local PostgreSQL 18. Still open: supplier create/edit and evaluation, reorder PRs, PO balance cancellation, and the receiving screen.
- Progress updated 2026-11-13 (Phase 3 close-out, branch `test/phase3-role-blocks`): a manual run of the local app with every seeded account confirmed each role's menu and that every other screen opened by URL ends at `/forbidden` with a `blocked:open-screen:*` audit row (Phase 1 item). Scenario 12 for reserve, prepare AR, and dispatch is covered by `requisition.actions.test.ts` (requester, mechanic, and approver blocked and audited; custodian passes). The manual run also covered scenario 1 (stock deducted once at dispatch), the partial issue and remainder (two dispatches, each deducting only its sent quantity), a double-clicked and a stale-tab dispatch (one deduction), and the screen states. #30 was compared with the merged code: dispatch and Connector A (an approved request appears in the issue queue and notifies the Custodian) are in place. Fixed on this branch: a prepared but unreleased AR was shown as dispatched and in transit. The header status while a partial remainder waits for its next AR is proposed in `docs/PLAN.md` section 3, decision 11. Not yet run on the deployed site.
- Progress updated 2026-11-17 (Phase 4, branch `feat/delivery-internal-acceptance`): the delivery module now covers the Internal Delivery queue (connector C), requester acceptance with AR signing, partial acceptance and RDRs, returns into held stock, return inspection (usable, damaged, uncertain), and the approver's replacement or cancellation with connector F. A new proposed status, Delivered, marks a request whose approved quantities are all accepted or cancelled until the approver marks it Fulfilled (decision 5); migration `0006_requisition_delivered_status.sql` must be applied to the hosted database. Scenarios 1 to 3 passed in `internal-delivery.service.test.ts` against a local PostgreSQL 18 test database when written; after the restore and the review fixes, the full suite (308 tests in 42 files) was re-run against a fresh local PostgreSQL 18 database with lint and the build clean. Delivered has its own column and tab on the requester and approver lists. Known limit carried from Phase 3: a dispatch line draws on one reservation, so a line reserved in two passes is sent as two deliveries.
- Progress updated 2026-11-19 (Phase 5 accounting, branch `feat/purchasing-accounting`): Accounting can review a PO with supplier, source PR, line quantities, version comparison and version history; both approve and return now require a budget reason. Accounting and Purchasing Staff have an open PO follow-up with committed, received and outstanding value. Accounting can cancel a PO's remaining balance with a reason; a partially received PO becomes Closed so accepted quantity still counts in PR coverage, an unreceived PO becomes Cancelled, and the reopened PR is connector G's demand review. Closed POs now count accepted quantity when a PR computes its remaining orderable quantity, preventing duplicate demand. Lint, unit tests and the production build pass. The DB-backed accounting tests are written but were not run because `TEST_DATABASE_URL` is empty; the hosted-project click-through and the migration application are still pending.
- Progress updated 2026-11-24 (Phase 3 close-out, branch `docs/phase-3-close-out`): #30 and #31 are both closed on GitHub (2026-11-14), so their boxes are now ticked. On `main` at PR #71, `npm run lint` is clean, `npm run test:run` passes 302 tests in 41 files with none skipped against a throwaway local PostgreSQL 18 database (`TEST_DATABASE_URL` set for the run only), and `npm run build` succeeds. This is the first run of the DB-backed tests, including the Phase 5 accounting ones that were written but not run on 2026-11-19. The header status while a partial remainder waits for its next AR is proposed as Out for Delivery (`docs/PLAN.md` section 3, decision 11). Still not run on the deployed site, and the Phase 5 migrations are still not applied on the hosted Supabase project.
- Progress updated 2026-11-27 (Phase 6 receiving core, branch `feat/supplier-receiving-core`): `receiveSupplierDelivery` in the delivery module records a supplier delivery against a Placed or Partially Received PO in one transaction. Each line is checked against the PO line's outstanding balance (ordered minus cancelled minus accepted), a delivery above it is blocked, accepted and rejected must add up to delivered, accepted quantity posts through `acceptSupplierReceipt` once per receipt line, and the PO moves to Partially Received or Closed with an audit entry. The server action allowed the Inventory Custodian and Delivery Operations at that point; since the receiving screen (#97) only the Inventory Custodian may record a delivery, and Delivery Operations views the queue. Scenario 5 (PO of 10, 6 accepted, 4 outstanding, next delivery checked against the 4) passes in `supplier-receiving.service.test.ts` (19 tests; full suite 327 tests in 43 files, main 308 in 42) against a local PostgreSQL 18 test database. No receiving screen yet (PR B); SDR, commitments, follow-up delivery against commitments and connector D are PR C. No migration.
- Progress updated 2026-11-27 (Phase 6 SDR and connector D, branch `feat/supplier-discrepancy-connector-d`): a supplier receipt opens SDRs for rejected and short quantities, resolves the agreed replacements it delivers, and notifies the Custodian of requests awaiting the received items (connector D, no second stock posting). SDRs move Open, Agreed, Resolved with a replace, credit, or cancel commitment; a cancel commitment uses the existing connector G cancellation by Accounting. Services and server actions only: there is no SDR screen yet. Vitest tests cover scenarios 4 to 7; none of them was run on the deployed site. No migration.
- Progress updated 2026-12-01 (Phase 6 SDR screen, working tree on `main`): `/delivery/sdr` now lists SDRs. The Custodian records a report by hand against a placed, partially received, or closed PO and corrects it while Open; Purchasing Staff agree a replace, credit, or cancel commitment; either role resolves an agreed report. The screen is wired to the existing server actions, so it adds no business rule and no migration. Purchasing Staff now see the screen in their menu, and the navigation marks it built. `npm run lint`, `npm run test:run` (144 unit tests passed; 230 DB-backed tests skipped because `TEST_DATABASE_URL` was unset), and `npm run build` pass. Not run on the deployed site.
- Progress updated 2026-12-02 (Connector G follow-up, branch `feat/connector-g-demand-review`): the Purchasing PR queue now shows committed and remaining quantity per line, highlights uncovered demand, and marks a PR reopened after a balance cancellation. The Purchasing notification uses `purchase_requisition_reopened` and opens the PR queue with `Review demand`; the Accounting review shows agreed SDR cancel context and prefills an editable reason. Purchasing Staff can cancel a dead open PR with a reason when no linked PO is pending, for revision, approved, placed, or partially received; cancellation writes an audit row, notifies the Custodian, and changes no PO, requisition, or stock. C21 is resolved. C3/C9 remain accepted prototype limits for requisition-header cancellation. `npm run lint`, `npm run test:run` (420/420 against an isolated local PostgreSQL 18 database), and `npm run build` pass. The local browser walkthrough and deployed QA remain pending.
- Progress updated 2026-12-04 (docs sync): `BUSINESS_RULES.md` statuses were re-checked against `main`. Connector A, approver routing and requisition self-approval, derived line quantities, connector D, requisition/purchase separation, and the requisition timeline are now marked Built. Account administration, standalone balance cancellation, and the attachment screen stay Planned with their built parts noted. No code changed.
- Progress updated 2026-12-08 (Phase 6 supplier receipt document, branch `feat/purchasing-DR-signing`): every recorded supplier receipt now opens at `/delivery/receipts/<id>` as a printable Supplier Receipt (`SR-####`) with the supplier, PO, supplier delivery receipt number, invoice number, delivered-by name, inspected lines, and accepted value. The Custodian signs it once in the system; signing stores the signer and time, writes a `supplier_receipt.sign` audit row, refuses a second signature, and changes no stock or PO figure. Recording a delivery accepts an optional delivered-by name and opens the new page. Migration `0009_unusual_genesis.sql` adds `supplier_receipts.delivered_by_name` and `supplier_receipts.signed_by` and has not been applied to the hosted database. `npm run lint`, the full suite (494 tests in 59 files against an isolated local PostgreSQL 18 database), and `npm run build` pass. The printed A4 output has not been checked in a browser or on the deployed site.
- Progress updated 2026-12-08 (Phase 4 deployed check): section 9 scenarios 1 to 3 passed on the deployed site, with the database checked by read-only queries. RF-202612-017 was fully accepted and fulfilled with stock deducted once at dispatch. RF-202612-018 was partly issued and partly accepted, and returned to Approved after a replacement was approved. Its rejected tire was returned and marked damaged. RF-202612-019 was rejected in full, returned as one usable and one uncertain (held) tire, cancelled by the approver, and fulfilled. This meets the section 9 expected result for scenario 2 (the remainder returns through connector F and the request stays open). QA-E2E-02 also requires that the remainder can be issued later; that was not run on the deployed site, so it stays open.
- Progress updated 2026-12-08 (hosted migrations): `0007`, `0008`, and `0009` were applied to the hosted database with `npm run db:migrate`, which replaces the "not applied" statements in earlier notes. The new tables and columns were confirmed by query; the supplier quote, delivery fee, and receipt signing screens have not been clicked through on the deployed site.
- Progress updated 2026-12-09 (Phase 7/8 wrap-up, docs only): the role dashboard is built, and the low-stock/reorder coverage is in place for scenario 9. The shared forms register and related-form chains, the in-flight stage matrix, the exceptions list, and the admin user view are also built. Recent fixes: the DB client now times out unanswered pooler queries (#145) and the in-flight table opens linked Purchasing/Accounting readers at the RF print sheet (#148). `npm run lint` and `npm run build` pass; `npm run test:run` passes 274 unit tests with the DB-backed suites skipped because `TEST_DATABASE_URL` is unset. Phase 7's deployed verification and every Phase 8 deliverable (deployed scenario run, opening balances, demo script, user guide) remain open.
- Progress updated 2026-12-09 (forms access follow-up): returns now have a read-only Item Return sheet at `/delivery/returns/[returnId]/print`. The register and related-forms tables link to it for requesters, approvers, and linked PR/PO readers; working delivery roles keep the inspection-queue link and gain the print link. The sheet shows the return lines, condition, inspection dates, and the RDR problem only to viewers who can already read the request. An uncertain inspection now keeps the return row **Awaiting inspection** because pending inspection counts `hold` lines rather than missing inspection dates. No database change.
- Keep this checklist synchronized with issue and pull request status.
- Do not mark a phase complete until its PLAN.md exit criterion is verified.
- Closed issues are intentionally omitted from the unfinished-work lists.
