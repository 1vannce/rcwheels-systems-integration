import dotenv from "dotenv";
import postgres from "postgres";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const helperDirectory = dirname(fileURLToPath(import.meta.url));
const worktreeEnv = dotenv.config({
  path: resolve(helperDirectory, "..", ".env"),
  quiet: true,
});
const env = worktreeEnv.parsed;
const databaseUrl = env?.DATABASE_URL;
const supabaseUrl = env?.NEXT_PUBLIC_SUPABASE_URL;
if (!databaseUrl || !supabaseUrl) {
  throw new Error("The worktree .env must contain the disposable Supabase URL and DATABASE_URL.");
}

const databaseTarget = new URL(databaseUrl);
const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
const poolerUser = decodeURIComponent(databaseTarget.username);
if (
  databaseTarget.port !== "6543" ||
  !databaseTarget.hostname.endsWith(".pooler.supabase.com") ||
  !projectRef ||
  !poolerUser.endsWith(`.${projectRef}`)
) {
  throw new Error("DATABASE_URL must use this Supabase project's transaction pooler on port 6543.");
}

// Read only the worktree file so a shell-level DATABASE_URL cannot redirect the helper.
const db = postgres(databaseUrl, { prepare: false, max: 1 });
const seededItems = [
  { code: "TIRE-1757013", openingQuantity: "8" },
  { code: "TIRE-1956515", openingQuantity: "14" },
  { code: "RIM-15ALLOY", openingQuantity: "6" },
  { code: "VALVE-TR413", openingQuantity: "120" },
  { code: "WEIGHT-10G", openingQuantity: "250" },
  { code: "LUG-M12", openingQuantity: "96" },
  { code: "TIRE-205-55R16", openingQuantity: "10" },
  { code: "RIM-17-ALLOY", openingQuantity: "4" },
  { code: "OIL-5W30-SYN", openingQuantity: "12" },
  { code: "OIL-10W40-SEM", openingQuantity: "8" },
  { code: "BRAKE-PAD-FR", openingQuantity: "4" },
  { code: "CLEAN-BRAKE-AERO", openingQuantity: "12" },
  { code: "SHOP-GLOVES-L", openingQuantity: "8" },
  { code: "OFFICE-PAPER-A4", openingQuantity: "8" },
  { code: "SANITIZER-500ML", openingQuantity: "8" },
] as const;

const requiredTables = [
  "roles",
  "users",
  "notifications",
  "document_attachments",
  "audit_log",
  "supplier_receipts",
  "supplier_receipt_lines",
  "supplier_discrepancies",
  "supplier_commitments",
  "internal_discrepancies",
  "returns",
  "return_lines",
  "items",
  "stock_balances",
  "stock_reservations",
  "stock_adjustments",
  "stock_movements",
  "suppliers",
  "purchase_requisitions",
  "purchase_requisition_lines",
  "supplier_quotes",
  "supplier_quote_lines",
  "purchase_orders",
  "purchase_order_lines",
  "purchase_order_revisions",
  "requisitions",
  "requisition_lines",
  "requisition_status_history",
  "dispatches",
  "dispatch_lines",
  "acknowledgement_receipts",
] as const;

function report(id: string, passed: boolean, detail: string) {
  console.log(`${passed ? "PASS" : "FAIL"} ${id}: ${detail}`);
  return passed;
}

async function main() {
  let passed = true;
  try {
    const tables = await db`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
    `;
    const foundTables = new Set(tables.map(({ table_name }) => table_name));
    const missingTables = requiredTables.filter((table) => !foundTables.has(table));
    const tablesPresent = missingTables.length === 0;
    passed = report(
      "QA-ENV-04 table check",
      tablesPresent,
      tablesPresent
        ? `all ${requiredTables.length} schema tables exist; run npm run db:migrate separately`
        : `missing tables: ${missingTables.join(", ")}`,
    ) && passed;
    if (!tablesPresent) {
      process.exitCode = 1;
      return;
    }

    const [seedCounts] = await db`
      SELECT
        (SELECT count(*)::int FROM roles) AS roles,
        (SELECT count(*)::int FROM users) AS users,
        (SELECT count(*)::int FROM items) AS items,
        (SELECT count(*)::int FROM suppliers) AS suppliers
    `;
    const expectedCounts = { roles: 8, users: 11, items: 6, suppliers: 3 };
    const countsMatch = Object.entries(expectedCounts).every(
      ([key, expected]) => seedCounts[key as keyof typeof expectedCounts] === expected,
    );

    let openingMovementsMatch = true;
    let balancesMatchMovements = true;
    for (const item of seededItems) {
      const [movement] = await db`
        SELECT
          (SELECT count(*)::int FROM items WHERE item_code = ${item.code}) AS item_count,
          (
            SELECT count(*)::int
            FROM stock_movements AS movements
            JOIN stock_balances AS balances
              ON balances.stock_balance_id = movements.stock_balance_id
            JOIN items
              ON items.item_id = balances.item_id
            WHERE items.item_code = ${item.code}
              AND balances.condition = 'usable'
              AND movements.movement_type = 'opening_balance'
          ) AS opening_movement_count,
          (
            SELECT count(*)::int
            FROM stock_movements AS movements
            JOIN stock_balances AS balances
              ON balances.stock_balance_id = movements.stock_balance_id
            JOIN items
              ON items.item_id = balances.item_id
            WHERE items.item_code = ${item.code}
              AND balances.condition = 'usable'
              AND movements.movement_type = 'opening_balance'
              AND movements.event_key = ${`opening_balance:seed:${item.code}`}
          ) AS seed_movement_count,
          (
            SELECT min(movements.quantity_delta)::text
            FROM stock_movements AS movements
            JOIN stock_balances AS balances
              ON balances.stock_balance_id = movements.stock_balance_id
            JOIN items
              ON items.item_id = balances.item_id
            WHERE items.item_code = ${item.code}
              AND balances.condition = 'usable'
              AND movements.movement_type = 'opening_balance'
              AND movements.event_key = ${`opening_balance:seed:${item.code}`}
          ) AS opening_quantity,
          (
            SELECT balances.quantity_on_hand::text
            FROM stock_balances AS balances
            JOIN items ON items.item_id = balances.item_id
            WHERE items.item_code = ${item.code}
              AND balances.condition = 'usable'
          ) AS balance_quantity,
          (
            SELECT coalesce(sum(movements.quantity_delta), 0)::text
            FROM stock_balances AS balances
            JOIN items ON items.item_id = balances.item_id
            LEFT JOIN stock_movements AS movements
              ON movements.stock_balance_id = balances.stock_balance_id
            WHERE items.item_code = ${item.code}
              AND balances.condition = 'usable'
          ) AS movement_total
      `;
      const movementMatches =
        movement.item_count === 1 &&
        movement.opening_movement_count === 1 &&
        movement.seed_movement_count === 1 &&
        Number(movement.opening_quantity) === Number(item.openingQuantity);
      const balanceMatches =
        movement.balance_quantity !== null &&
        Number(movement.balance_quantity) === Number(movement.movement_total);
      openingMovementsMatch = movementMatches && openingMovementsMatch;
      balancesMatchMovements = balanceMatches && balancesMatchMovements;
      if (!movementMatches || !balanceMatches) {
        console.log(
          `FAIL seed evidence ${item.code}: item=${movement.item_count}, opening movements=${movement.opening_movement_count}, seed movements=${movement.seed_movement_count}, opening quantity=${movement.opening_quantity ?? "missing"}, balance=${movement.balance_quantity ?? "missing"}, movement total=${movement.movement_total}`,
        );
      }
    }

    const seedCheckPassed = countsMatch && balancesMatchMovements;
    passed = report(
      "QA-ENV-05",
      seedCheckPassed,
      `seed row counts roles=${seedCounts.roles}, users=${seedCounts.users}, items=${seedCounts.items}, suppliers=${seedCounts.suppliers}; expected 8, 11, 6, 3; stock balances reconcile to movements=${balancesMatchMovements}`,
    ) && passed;
    passed = report(
      "QA-ENV-15",
      openingMovementsMatch,
      openingMovementsMatch
        ? "each seeded item has exactly one opening movement with its seeded quantity"
        : "one or more seeded items have a missing, duplicate, or incorrect opening movement",
    ) && passed;

    if (!passed) {
      process.exitCode = 1;
    }
  } finally {
    await db.end();
  }
}

main().catch(() => {
  console.error("Pre-flight SQL checks could not complete; DATABASE_URL was not printed.");
  process.exitCode = 1;
});
