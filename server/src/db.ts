import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const dataDir = path.join(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "hemosync.db");
export const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS transfusion_requests (
      id TEXT PRIMARY KEY,
      request_code TEXT UNIQUE NOT NULL,
      hospital_name TEXT NOT NULL,
      is_emergency INTEGER NOT NULL DEFAULT 0,
      request_date TEXT NOT NULL,
      pickup_deadline_status TEXT NOT NULL DEFAULT 'On Time',
      status TEXT NOT NULL DEFAULT 'Pending',
      patient_name TEXT NOT NULL,
      age_or_dob TEXT NOT NULL,
      sex TEXT NOT NULL,
      ward TEXT NOT NULL,
      hospital_no TEXT NOT NULL,
      address_woreda TEXT DEFAULT '',
      address_kebele TEXT DEFAULT '',
      address_house_no TEXT DEFAULT '',
      diagnosis TEXT NOT NULL,
      blood_group TEXT NOT NULL DEFAULT 'Unknown',
      prev_transfusions INTEGER NOT NULL DEFAULT 0,
      prev_transfusions_details TEXT DEFAULT '',
      prev_pregnancies INTEGER NOT NULL DEFAULT 0,
      prev_pregnancies_details TEXT DEFAULT '',
      reason_for_transfusion TEXT NOT NULL,
      requesting_doctor_name TEXT NOT NULL,
      doctor_signature_b64 TEXT NOT NULL,
      lab_technician_name TEXT DEFAULT '',
      lab_technician_signature_b64 TEXT DEFAULT '',
      lab_confirmed_at TEXT DEFAULT '',
      ai_recommended_summary TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS requested_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      product_type TEXT NOT NULL,
      units_requested INTEGER NOT NULL,
      date_required TEXT NOT NULL,
      time_required TEXT NOT NULL,
      FOREIGN KEY (request_id) REFERENCES transfusion_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cross_match_units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      unit_number TEXT NOT NULL,
      blood_group TEXT NOT NULL,
      blood_bag_exp TEXT NOT NULL,
      immediate_spin TEXT NOT NULL,
      complete_cross_match_coombs TEXT NOT NULL,
      match_date TEXT NOT NULL,
      cross_matched_by TEXT NOT NULL,
      technician_signature_b64 TEXT NOT NULL,
      FOREIGN KEY (request_id) REFERENCES transfusion_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS blood_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_name TEXT NOT NULL,
      is_local_facility INTEGER NOT NULL DEFAULT 0,
      blood_group TEXT NOT NULL,
      product_type TEXT NOT NULL,
      units_available INTEGER NOT NULL DEFAULT 0,
      contact_phone TEXT DEFAULT '',
      last_updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hospital_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  ensureExtraColumns();
  seedDefaults();
}

function ensureExtraColumns(): void {
  const existingCols = db
    .prepare("PRAGMA table_info(transfusion_requests)")
    .all() as Array<{ name: string }>;
  const colNames = new Set(existingCols.map((c) => c.name));

  const newColumns: Array<[string, string]> = [
    ["doc_number", "TEXT DEFAULT 'ZMHL/IMH/F 5.4-018'"],
    ["copy_no", "TEXT DEFAULT ''"],
    ["time_sample_collected", "TEXT DEFAULT ''"],
    ["time_result_released", "TEXT DEFAULT ''"],
    ["emergency_xm_result", "TEXT DEFAULT ''"],
    ["emergency_xm_done_by", "TEXT DEFAULT ''"],
    ["emergency_xm_reviewed_by", "TEXT DEFAULT ''"],
    ["emergency_xm_date", "TEXT DEFAULT ''"],
    ["tube_xm_result", "TEXT DEFAULT ''"],
    ["tube_xm_done_by", "TEXT DEFAULT ''"],
    ["tube_xm_reviewed_by", "TEXT DEFAULT ''"],
    ["tube_xm_date", "TEXT DEFAULT ''"],
    ["tube_xm_comment", "TEXT DEFAULT ''"],
    // FRM-INF-MED-01 Page 1 & Page 2 (Blood Bank Issue + Nurse Transfusion Record)
    ["date_of_issue", "TEXT DEFAULT ''"],
    ["transfusion_date", "TEXT DEFAULT ''"],
    ["transfusion_start_time", "TEXT DEFAULT ''"],
    ["transfusion_end_time", "TEXT DEFAULT ''"],
    ["transfusing_nurse_name", "TEXT DEFAULT ''"],
    ["nurse_signature_b64", "TEXT DEFAULT ''"],
    ["transfusion_reaction", "INTEGER NOT NULL DEFAULT 0"],
    ["transfusion_reaction_details", "TEXT DEFAULT ''"],
  ];

  for (const [colName, colDef] of newColumns) {
    if (!colNames.has(colName)) {
      db.exec(`ALTER TABLE transfusion_requests ADD COLUMN ${colName} ${colDef}`);
    }
  }
}

function seedDefaults(): void {
  const insertSetting = db.prepare(`INSERT OR IGNORE INTO hospital_settings (key, value) VALUES (?, ?)`);
  insertSetting.run("hospital_name", "Zewditu Memorial Hospital");
  insertSetting.run("daily_pickup_deadline", "14:00");

  const inventoryCount = db.prepare("SELECT COUNT(*) as count FROM blood_inventory").get() as { count: number };
  if (inventoryCount.count === 0) {
    const now = new Date().toISOString();
    const insertInv = db.prepare(
      `INSERT INTO blood_inventory (facility_name, is_local_facility, blood_group, product_type, units_available, contact_phone, last_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const seedRows: Array<[string, number, string, string, number, string]> = [
      ["Zewditu Memorial Hospital", 1, "O+", "PRBC", 14, "Ext. 204"],
      ["Zewditu Memorial Hospital", 1, "A+", "PRBC", 9, "Ext. 204"],
      ["Zewditu Memorial Hospital", 1, "B+", "PRBC", 6, "Ext. 204"],
      ["Zewditu Memorial Hospital", 1, "O-", "PRBC", 2, "Ext. 204"],
      ["Zewditu Memorial Hospital", 1, "AB-", "PRBC", 0, "Ext. 204"],
      ["Tikur Anbessa Specialized Hospital", 0, "AB-", "PRBC", 3, "+251-11-551-1211"],
      ["Tikur Anbessa Specialized Hospital", 0, "O-", "PRBC", 5, "+251-11-551-1211"],
      ["St. Paul's Hospital Millennium Medical College", 0, "B-", "PRBC", 4, "+251-11-275-0125"],
    ];
    db.transaction(() => {
      for (const row of seedRows) insertInv.run(...row, now);
    })();
  }
}