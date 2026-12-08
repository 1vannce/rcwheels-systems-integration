import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { FormRegisterTable } from "@/components/form-register-table";
import { TableFilterBar } from "@/components/table-filter-bar";
import { TablePagination } from "@/components/table-pagination";
import { buildTableHref, parseTableParams, type SearchParamsRecord } from "@/lib/table-params";
import {
  filterFormRows,
  formModules,
  formRowScopes,
  formRowSortKeys,
  formTypeLabels,
  formTypes,
  mergeFormRows,
  paginateRows,
  requireUser,
  sortFormRows,
  type FormModule,
  type FormRowFilters,
  type FormRowScope,
  type FormStatusTone,
  type FormType,
} from "@/modules/core";
import { listDeliveryFormRowsService } from "@/modules/delivery";
import { listInventoryFormRowsService } from "@/modules/inventory";
import {
  listLinkedRequisitionIdsService,
  listPurchasingFormRowsService,
} from "@/modules/purchasing";
import { listRequisitionFormRowsService } from "@/modules/requisition";

export const metadata: Metadata = { title: "Forms" };

// The register reads the signed-in user and every module's rows at request
// time, so navigating here waits for that data instead of showing a shell.
export const instant = false;

const formStatusTones = [
  "waiting",
  "active",
  "review",
  "done",
  "closed",
] as const satisfies readonly FormStatusTone[];

const statusOptions = [
  { value: "waiting", label: "Waiting" },
  { value: "active", label: "Active" },
  { value: "review", label: "In review" },
  { value: "done", label: "Done" },
  { value: "closed", label: "Closed" },
];

export default async function FormsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const user = await requireUser();
  const params = parseTableParams((await searchParams) ?? {}, {
    sortKeys: formRowSortKeys,
    defaultDir: "desc",
    filters: {
      type: formTypes,
      module: formModules,
      status: formStatusTones,
      scope: formRowScopes,
      q: "text",
      from: "date",
      to: "date",
    },
  });

  const linkedRequisitionIds = await listLinkedRequisitionIdsService(user);
  const [requisitionRows, purchasingRows, inventoryRows, deliveryRows] =
    await Promise.all([
      listRequisitionFormRowsService(user, linkedRequisitionIds),
      listPurchasingFormRowsService(user),
      listInventoryFormRowsService(user),
      listDeliveryFormRowsService(user),
    ]);

  const filters: FormRowFilters = {
    type: params.filters.type as FormType | undefined,
    module: params.filters.module as FormModule | undefined,
    status: params.filters.status as FormStatusTone | undefined,
    scope: params.filters.scope as FormRowScope | undefined,
    q: params.filters.q,
    from: params.filters.from,
    to: params.filters.to,
  };

  const rows = mergeFormRows(
    requisitionRows,
    purchasingRows,
    inventoryRows,
    deliveryRows,
  );
  const filtered = filterFormRows(rows, filters, user);
  const sorted = sortFormRows(filtered, params.sort, params.dir);
  const page = paginateRows(sorted, params.page, params.pageSize);

  const hrefForPage = (nextPage: number) =>
    buildTableHref("/forms", {
      ...params.filters,
      sort: params.sort,
      dir: params.dir,
      page: nextPage,
    });

  return (
    <>
      <PageHeader
        title="Forms"
        description="Every requisition, purchase, delivery, and inventory form you may read, in one place. Linked records open their read-only sheet."
      />
      <TableFilterBar
        action="/forms"
        hidden={{ sort: params.sort, dir: params.dir }}
        fields={[
          {
            kind: "search",
            name: "q",
            label: "Search",
            value: params.filters.q,
            placeholder: "Reference, owner, status",
          },
          {
            kind: "select",
            name: "type",
            label: "Type",
            value: params.filters.type,
            options: formTypes.map((value) => ({
              value,
              label: formTypeLabels[value],
            })),
          },
          {
            kind: "select",
            name: "module",
            label: "Module",
            value: params.filters.module,
            options: formModules.map((value) => ({ value, label: value })),
          },
          {
            kind: "select",
            name: "status",
            label: "Status",
            value: params.filters.status,
            options: statusOptions,
          },
          {
            kind: "select",
            name: "scope",
            label: "Scope",
            value: params.filters.scope,
            allLabel: "All forms",
            options: [
              { value: "mine", label: "Mine" },
              { value: "waiting", label: "Waiting on me" },
            ],
          },
          {
            kind: "date",
            name: "from",
            label: "From",
            value: params.filters.from,
          },
          {
            kind: "date",
            name: "to",
            label: "To",
            value: params.filters.to,
          },
        ]}
      />
      <FormRegisterTable rows={page.rows} />
      <TablePagination
        page={page.page}
        pageSize={page.pageSize}
        total={page.total}
        hrefForPage={hrefForPage}
      />
    </>
  );
}
