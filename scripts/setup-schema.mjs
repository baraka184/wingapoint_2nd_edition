// WingaPoint: creates the whole Appwrite database schema in one run.
// Safe to run again: anything that already exists is skipped.
//
//   cd scripts
//   npm install
//   (set APPWRITE_API_KEY, see APPWRITE_SETUP.md)
//   node setup-schema.mjs
//
// Ported from the old MariaDB schema (wingapointdb). Key differences:
//  - users / otps / sessions / user_roles are gone: Appwrite Auth + `profiles` replace them.
//  - Appwrite cannot hide single columns, so sensitive data (NIN, documents, delivery OTP)
//    lives in separate tables with strict permissions.
//  - Nobody writes from the browser. Every write goes through a Function (wp-api, coming next).
//    Visibility is controlled by ROW permissions that the Function sets.
//  - Money is stored as whole TZS (integer). IDs are strings. Files are Storage file IDs.

import { Client, TablesDB, Permission, Role, Query } from "node-appwrite";

const ENDPOINT = process.env.APPWRITE_ENDPOINT || "https://fra.cloud.appwrite.io/v1";
const PROJECT = process.env.APPWRITE_PROJECT_ID || "6b1719f8000288fa9fcf";
const KEY = process.env.APPWRITE_API_KEY;
const DB = process.env.APPWRITE_DATABASE_ID || "wingapoint";

if (!KEY) {
  console.error("Missing APPWRITE_API_KEY. See APPWRITE_SETUP.md, step 4.");
  process.exit(1);
}

const db = new TablesDB(
  new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY)
);

// ---------- column helpers ----------
const v = (key, size, o = {}) => ({ type: "varchar", key, size, ...o });
const tx = (key, o = {}) => ({ type: "text", key, ...o });
const n = (key, o = {}) => ({ type: "int", key, ...o });
const fl = (key, o = {}) => ({ type: "float", key, ...o });
const bo = (key, o = {}) => ({ type: "bool", key, ...o });
const dt = (key, o = {}) => ({ type: "datetime", key, ...o });
const en = (key, values, o = {}) => ({ type: "enum", key, values, ...o });
// o.req = required, o.def = default (only for optional columns), o.array = array

const ID36 = (key, o = {}) => v(key, 36, o); // user / row / file ids

// ---------- shared enums ----------
const IDENT = ["pending", "verified", "failed", "manual_review"];
const SUB = ["pending", "verified", "rejected"];
const SUB_NC = ["pending", "verified", "rejected", "needs_correction"];
const OVERALL = ["pending", "under_review", "approved", "rejected", "suspended"];
const OVERALL_SHOP = ["pending", "under_review", "approved", "rejected", "needs_correction", "suspended"];
const VEHICLES = ["bodaboda", "bajaji", "carry", "mabasi_mikoani"];
const REGIONS = [
  "Arusha", "Dar es Salaam", "Dodoma", "Geita", "Iringa", "Kagera", "Katavi", "Kigoma",
  "Kilimanjaro", "Lindi", "Manyara", "Mara", "Mbeya", "Morogoro", "Mtwara", "Mwanza",
  "Njombe", "Pwani", "Rukwa", "Ruvuma", "Shinyanga", "Simiyu", "Singida", "Songwe",
  "Tabora", "Tanga", "Kaskazini Unguja", "Kusini Unguja", "Mjini Magharibi",
  "Kaskazini Pemba", "Kusini Pemba",
];

// ---------- table-level permissions ----------
// Nobody can create/update/delete from the browser. Only Functions (API key) write.
const PUBLIC_READ = [Permission.read(Role.any())];
const ADMIN_READ = [
  Permission.read(Role.label("admin")),
  Permission.read(Role.label("superadmin")),
];
// With rowSecurity ON, the Function adds per-row read permissions (owner, buyer, driver...).

const TABLES = [
  {
    id: "categories",
    perms: PUBLIC_READ,
    rowSecurity: false,
    cols: [
      v("name", 50, { req: true }),
      n("sort_order", { def: 0 }),
      fl("commission_pct"), // platform commission, e.g. 5 = 5%
    ],
    idx: [["uq_category_name", "unique", ["name"]]],
  },
  {
    id: "profiles", // one row per Auth user (row id = user id). Replaces users + user_roles.
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      v("name", 100, { req: true }),
      v("email", 255, { req: true }),
      v("phone", 20),
      dt("date_of_birth"),
      en("gender", ["male", "female", "other"]),
      en("region", REGIONS),
      v("roles", 32, { req: true, array: true }), // approved roles only
      en("status", ["active", "suspended"], { def: "active" }),
    ],
    idx: [["uq_profile_email", "unique", ["email"]]],
  },
  {
    id: "shops", // public fields only. Visible to everyone once approved (Function adds read(any)).
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("owner_id", { req: true }),
      v("shop_name", 100, { req: true }),
      tx("description"),
      v("location", 255, { req: true }),
      fl("latitude"),
      fl("longitude"),
      ID36("logo_file"),
      ID36("banner_file"),
      en("business_type", ["retail", "wholesale", "manufacturer", "service_provider", "other"]),
      v("business_category", 100),
      en("verification_status", OVERALL_SHOP, { def: "pending" }),
    ],
    idx: [
      ["idx_shop_owner", "key", ["owner_id"]],
      ["idx_shop_status", "key", ["verification_status"]],
    ],
  },
  {
    id: "shop_private", // verification data. Row id = shop id. Never public.
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("shop_id", { req: true }),
      ID36("owner_id", { req: true }),
      v("owner_legal_full_name", 100),
      v("owner_nin_number", 25),
      en("owner_identity_status", IDENT, { def: "pending" }),
      ID36("owner_selfie_file"),
      bo("owner_selfie_verified", { def: false }),
      v("license_number", 50),
      ID36("license_file"),
      en("license_status", SUB_NC, { def: "pending" }),
      bo("tra_verified"),
      v("business_registration_number", 50),
      ID36("business_registration_file"),
      en("business_registration_status", SUB_NC, { def: "pending" }),
      v("tin_number", 50),
      ID36("tax_clearance_file"),
      en("tax_clearance_status", SUB_NC, { def: "pending" }),
      ID36("premise_proof_file"),
      en("premise_proof_status", SUB_NC, { def: "pending" }),
      en("verification_status", OVERALL_SHOP, { def: "pending" }),
      tx("rejection_reason"),
      v("correction_field", 50),
      tx("correction_reason"),
      ID36("verified_by"),
      dt("verified_at"),
      dt("last_reviewed_at"),
    ],
    idx: [
      ["uq_shop_nin", "unique", ["owner_nin_number"]],
      ["idx_sp_shop", "key", ["shop_id"]],
      ["idx_sp_owner", "key", ["owner_id"]],
      ["idx_sp_status", "key", ["verification_status"]],
    ],
  },
  {
    id: "shop_images",
    perms: PUBLIC_READ,
    rowSecurity: false,
    cols: [ID36("shop_id", { req: true }), ID36("file_id", { req: true }), v("angle", 20)],
    idx: [["idx_si_shop", "key", ["shop_id"]]],
  },
  {
    id: "shop_moderators",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("shop_id", { req: true }),
      ID36("user_id", { req: true }),
      en("permissions", ["products", "products_orders"], { def: "products" }),
      ID36("added_by"),
    ],
    idx: [
      ["uq_shop_worker", "unique", ["shop_id", "user_id"]],
      ["idx_sm_user", "key", ["user_id"]],
    ],
  },
  {
    id: "products", // visible to everyone while active and shop approved (Function sets read(any)).
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("shop_id", { req: true }),
      ID36("category_id"),
      v("title", 150, { req: true }),
      tx("description", { req: true }),
      n("price", { req: true, min: 0 }), // whole TZS
      en("item_condition", ["New", "Used"], { req: true }),
      n("stock_quantity", { def: 1, min: 0 }),
      bo("is_active", { def: true }),
      bo("is_highlight", { def: false }),
    ],
    idx: [
      ["idx_prod_shop", "key", ["shop_id"]],
      ["idx_prod_cat", "key", ["category_id"]],
      ["ft_prod_title", "fulltext", ["title"]],
    ],
  },
  {
    id: "product_images",
    perms: PUBLIC_READ,
    rowSecurity: false,
    cols: [
      ID36("product_id", { req: true }),
      ID36("file_id", { req: true }),
      bo("is_main", { def: false }),
    ],
    idx: [["idx_pi_product", "key", ["product_id"]]],
  },
  {
    id: "winga_profiles",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("user_id", { req: true }),
      v("legal_full_name", 100),
      v("nin_number", 25),
      bo("nida_verified"),
      en("category", ["bidhaa", "viwanja", "magari"]),
      en("winga_subtype", ["shop_affiliated", "independent"]),
      ID36("sponsor_shop_id"),
      v("sponsor_shop_name", 150),
      ID36("license_file"),
      n("trust_score", { def: 100, min: 0, max: 100 }), // only the trust-score Function writes this
      ID36("guarantor_id"),
      en("identity_status", IDENT, { def: "pending" }),
      ID36("selfie_file"),
      bo("selfie_verified", { def: false }),
      en("document_status", ["not_required", "pending", "verified", "rejected", "manual_review"], { def: "not_required" }),
      en("verification_status", OVERALL, { def: "pending" }),
      tx("rejection_reason"),
      ID36("verified_by"),
      dt("verified_at"),
      dt("last_reviewed_at"),
    ],
    idx: [
      ["uq_winga_user", "unique", ["user_id"]],
      ["uq_winga_nin", "unique", ["nin_number"]],
      ["idx_winga_status", "key", ["verification_status"]],
    ],
  },
  {
    id: "winga_shop_sponsorships",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("winga_id", { req: true }),
      ID36("shop_id", { req: true }),
      en("status", ["pending", "approved", "rejected", "revoked"], { def: "pending" }),
      dt("requested_at"),
      dt("approved_at"),
      dt("rejected_at"),
      ID36("approved_by"),
      tx("rejection_reason"),
    ],
    idx: [
      ["uq_wss", "unique", ["winga_id", "shop_id", "status"]],
      ["idx_wss_shop", "key", ["shop_id"]],
      ["idx_wss_status", "key", ["status"]],
    ],
  },
  {
    id: "drivers", // verification + vehicle data. Never public.
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("user_id", { req: true }),
      v("legal_full_name", 100),
      v("nin_number", 25),
      en("identity_status", IDENT, { def: "pending" }),
      ID36("selfie_file"),
      bo("selfie_verified", { def: false }),
      v("residential_address", 255),
      ID36("profile_photo_file"),
      v("license_number", 50),
      en("license_class", ["A", "B", "C", "C1", "C2", "C3", "D", "E", "F", "G"]),
      dt("license_expiry_date"),
      ID36("license_file_front"),
      ID36("license_file_back"),
      en("license_status", SUB, { def: "pending" }),
      en("vehicle_type", VEHICLES, { req: true }),
      v("plate_number", 20, { req: true }),
      v("vehicle_model", 50),
      v("vehicle_color", 30),
      ID36("vehicle_document_file"),
      ID36("vehicle_image_file"),
      en("vehicle_status", SUB, { def: "pending" }),
      v("insurance_number", 50),
      dt("insurance_expiry_date"),
      ID36("insurance_document_file"),
      en("insurance_status", SUB, { def: "pending" }),
      v("inspection_certificate_number", 50),
      dt("inspection_date"),
      dt("inspection_expiry_date"),
      ID36("inspection_document_file"),
      en("inspection_status", SUB, { def: "pending" }),
      en("payout_method", ["mpesa", "tigopesa", "airtel"]),
      v("payout_phone", 15),
      en("verification_status", OVERALL, { def: "pending" }),
      tx("rejection_reason"),
      ID36("verified_by"),
      dt("verified_at"),
      dt("last_reviewed_at"),
    ],
    idx: [
      ["uq_driver_user", "unique", ["user_id"]],
      ["uq_driver_nin", "unique", ["nin_number"]],
      ["idx_driver_status", "key", ["verification_status"]],
    ],
  },
  {
    id: "driver_locations", // row id = driver user id. Updated through a Function.
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("driver_id", { req: true }),
      fl("latitude"),
      fl("longitude"),
      bo("is_online", { def: false }),
    ],
    idx: [["idx_dl_online", "key", ["is_online"]]],
  },
  {
    id: "digital_handshakes",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("winga_id", { req: true }),
      ID36("product_id", { req: true }),
      n("agreed_commission", { req: true, min: 0 }),
      v("unique_code", 50, { req: true }),
    ],
    idx: [
      ["uq_handshake_code", "unique", ["unique_code"]],
      ["idx_hs_winga", "key", ["winga_id"]],
    ],
  },
  {
    id: "orders", // readable by buyer, shop owner, assigned driver (Function sets row permissions)
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("customer_id", { req: true }),
      ID36("shop_id"),
      ID36("handshake_id"),
      ID36("delivery_agent_id"),
      ID36("cart_batch_id"),
      en("fulfillment_type", ["pickup", "delivery"], { def: "delivery" }),
      en("vehicle_type", VEHICLES),
      en("original_vehicle_type", VEHICLES),
      fl("distance_km"),
      fl("buyer_latitude"),
      fl("buyer_longitude"),
      n("total_amount", { req: true, min: 0 }),
      n("delivery_fee", { def: 0, min: 0 }),
      n("original_delivery_fee", { min: 0 }),
      tx("vehicle_change_note"),
      tx("shipping_address", { req: true }),
      v("recipient_name", 100),
      v("recipient_phone", 15),
      tx("delivery_instructions"),
      en(
        "order_status",
        ["pending_payment", "paid_escrow", "ready_for_delivery", "picked_up", "delivered", "completed", "disputed", "cancelled"],
        { def: "pending_payment" }
      ),
    ],
    idx: [
      ["idx_ord_customer", "key", ["customer_id"]],
      ["idx_ord_shop", "key", ["shop_id"]],
      ["idx_ord_agent", "key", ["delivery_agent_id"]],
      ["idx_ord_batch", "key", ["cart_batch_id"]],
      ["idx_ord_status", "key", ["order_status"]],
    ],
  },
  {
    id: "order_secrets", // row id = order id. Only the buyer can read the delivery OTP, never the driver or shop.
    perms: [],
    rowSecurity: true,
    cols: [ID36("order_id", { req: true }), v("delivery_otp", 6, { req: true })],
    idx: [["uq_secret_order", "unique", ["order_id"]]],
  },
  {
    id: "order_items",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("order_id", { req: true }),
      ID36("product_id", { req: true }),
      n("quantity", { req: true, min: 1 }),
      n("price_at_purchase", { req: true, min: 0 }),
    ],
    idx: [["idx_oi_order", "key", ["order_id"]]],
  },
  {
    id: "transactions",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("order_id"),
      ID36("user_id", { req: true }),
      n("amount", { req: true }),
      en("type", ["payment", "payout", "refund"], { req: true }),
      v("payment_reference", 100),
      en("status", ["pending", "success", "failed"], { def: "pending" }),
    ],
    idx: [
      ["idx_tx_order", "key", ["order_id"]],
      ["idx_tx_user", "key", ["user_id"]],
    ],
  },
  {
    id: "commissions",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("winga_id", { req: true }),
      ID36("order_id", { req: true }),
      n("amount", { req: true, min: 0 }),
      en("status", ["locked", "released", "disputed"], { def: "locked" }),
    ],
    idx: [
      ["idx_com_winga", "key", ["winga_id"]],
      ["idx_com_order", "key", ["order_id"]],
    ],
  },
  {
    id: "reviews", // public. The unique index closes the old duplicate-review race condition.
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("order_id", { req: true }),
      ID36("reviewer_id", { req: true }),
      ID36("reviewee_id", { req: true }),
      n("rating", { req: true, min: 1, max: 5 }),
      tx("comment"),
      ID36("photo_file"),
    ],
    idx: [
      ["uq_review", "unique", ["order_id", "reviewer_id", "reviewee_id"]],
      ["idx_rev_reviewee", "key", ["reviewee_id"]],
    ],
  },
  {
    id: "cart_items",
    perms: ADMIN_READ,
    rowSecurity: true,
    cols: [
      ID36("user_id", { req: true }),
      ID36("product_id", { req: true }),
      n("quantity", { def: 1, min: 1 }),
    ],
    idx: [["uq_cart", "unique", ["user_id", "product_id"]]],
  },
  {
    id: "verification_logs", // replaces shop_/winga_/driver_verification_logs. Admin read only.
    perms: ADMIN_READ,
    rowSecurity: false,
    cols: [
      en("subject_type", ["shop", "winga", "driver"], { req: true }),
      ID36("subject_id", { req: true }),
      ID36("admin_id"),
      v("action", 50, { req: true }),
      v("old_status", 50),
      v("new_status", 50),
      tx("reason"),
    ],
    idx: [["idx_vl_subject", "key", ["subject_type", "subject_id"]]],
  },
];

// Fixed category IDs match the marketplace buttons (1..8).
const CATEGORY_SEED = [
  ["1", "Clothing", 6],
  ["2", "Electronics", 3],
  ["3", "Spare Parts", 4],
  ["4", "Phones & Computers", 3],
  ["5", "Furniture", 4],
  ["6", "Food & Groceries", 5],
  ["7", "Beauty & Health", 6],
  ["8", "Vehicles", 2],
];

// ---------- runner ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function retry(fn, label) {
  for (let i = 0; i < 6; i++) {
    try {
      return await fn();
    } catch (e) {
      if (e.code === 409) return "exists";
      if (e.code === 429) {
        await sleep(2000 * (i + 1));
        continue;
      }
      throw new Error(`${label}: ${e.message}`);
    }
  }
  throw new Error(`${label}: rate limited too long`);
}

function createColumn(tableId, c) {
  const base = { databaseId: DB, tableId, key: c.key, required: !!c.req };
  const extra = {};
  if (c.def !== undefined) extra.xdefault = c.def;
  if (c.array) extra.array = true;
  switch (c.type) {
    case "varchar":
      return db.createVarcharColumn({ ...base, size: c.size, ...extra });
    case "text":
      return db.createTextColumn({ ...base, ...extra });
    case "int": {
      const r = {};
      if (c.min !== undefined) r.min = c.min;
      if (c.max !== undefined) r.max = c.max;
      return db.createIntegerColumn({ ...base, ...r, ...extra });
    }
    case "float":
      return db.createFloatColumn({ ...base, ...extra });
    case "bool":
      return db.createBooleanColumn({ ...base, ...extra });
    case "datetime":
      return db.createDatetimeColumn({ ...base, ...extra });
    case "enum":
      return db.createEnumColumn({ ...base, elements: c.values, ...extra });
    default:
      throw new Error(`Unknown column type ${c.type}`);
  }
}

async function waitForColumns(tableId) {
  const start = Date.now();
  while (Date.now() - start < 180000) {
    const res = await db.listColumns({
      databaseId: DB,
      tableId,
      queries: [Query.limit(200)],
    });
    const cols = res.columns || [];
    const bad = cols.filter((c) => c.status === "failed" || c.status === "stuck");
    if (bad.length) throw new Error(`${tableId}: column(s) failed: ${bad.map((c) => c.key).join(", ")}`);
    if (cols.every((c) => c.status === "available")) return;
    await sleep(1500);
  }
  throw new Error(`${tableId}: columns not ready after 3 minutes`);
}

async function main() {
  console.log(`Project ${PROJECT} on ${ENDPOINT}, database "${DB}"`);

  await retry(() => db.create({ databaseId: DB, name: "WingaPoint" }), "create database");

  for (const t of TABLES) {
    process.stdout.write(`\n[${t.id}] table... `);
    const made = await retry(
      () =>
        db.createTable({
          databaseId: DB,
          tableId: t.id,
          name: t.id,
          permissions: t.perms,
          rowSecurity: t.rowSecurity,
        }),
      `create table ${t.id}`
    );
    console.log(made === "exists" ? "exists" : "created");

    let created = 0;
    for (const c of t.cols) {
      const r = await retry(() => createColumn(t.id, c), `column ${t.id}.${c.key}`);
      if (r !== "exists") created++;
    }
    console.log(`  columns: ${created} new, ${t.cols.length - created} already there`);

    await waitForColumns(t.id);

    for (const [key, type, columns] of t.idx) {
      try {
        const r = await retry(
          () => db.createIndex({ databaseId: DB, tableId: t.id, key, type, columns }),
          `index ${t.id}.${key}`
        );
        console.log(`  index ${key}: ${r === "exists" ? "exists" : "created"}`);
      } catch (e) {
        console.warn(`  index ${key}: WARNING ${e.message}`);
      }
    }
  }

  console.log("\n[categories] seeding...");
  for (const [id, name, pct] of CATEGORY_SEED) {
    await db.upsertRow({
      databaseId: DB,
      tableId: "categories",
      rowId: id,
      data: { name, sort_order: Number(id), commission_pct: pct },
    });
  }

  console.log(`\nDone. ${TABLES.length} tables ready.`);
  console.log("Delete the API key now (Console > Overview > API keys).");
}

main().catch((e) => {
  console.error("\nFAILED:", e.message);
  process.exit(1);
});
