import { Router } from "express";
import { randomUUID } from "crypto";
import type { Server } from "socket.io";
import { db } from "../db";
import type { CrossMatchUnit, RequestedProduct, RequestStatus, TransfusionRequest } from "../types";

interface DbRequestRow {
  id: string;
  request_code: string;
  hospital_name: string;
  is_emergency: number;
  request_date: string;
  pickup_deadline_status: string;
  status: RequestStatus;
  patient_name: string;
  age_or_dob: string;
  sex: "M" | "F";
  ward: string;
  hospital_no: string;
  address_woreda: string;
  address_kebele: string;
  address_house_no: string;
  diagnosis: string;
  blood_group: TransfusionRequest["blood_group"];
  prev_transfusions: number;
  prev_transfusions_details: string;
  prev_pregnancies: number;
  prev_pregnancies_details: string;
  reason_for_transfusion: string;
  requesting_doctor_name: string;
  doctor_signature_b64: string;
  lab_technician_name: string;
  lab_technician_signature_b64: string;
  lab_confirmed_at: string;
  doc_number: string;
  copy_no: string;
  time_sample_collected: string;
  time_result_released: string;
  emergency_xm_result: string;
  emergency_xm_done_by: string;
  emergency_xm_reviewed_by: string;
  emergency_xm_date: string;
  tube_xm_result: string;
  tube_xm_done_by: string;
  tube_xm_reviewed_by: string;
  tube_xm_date: string;
  tube_xm_comment: string;
  date_of_issue: string;
  transfusion_date: string;
  transfusion_start_time: string;
  transfusion_end_time: string;
  transfusing_nurse_name: string;
  nurse_signature_b64: string;
  transfusion_reaction: number;
  transfusion_reaction_details: string;
  ai_recommended_summary: string;
  created_at: string;
}

function hydrate(row: DbRequestRow): TransfusionRequest {
  const products = db
    .prepare("SELECT * FROM requested_products WHERE request_id = ? ORDER BY id ASC")
    .all(row.id) as RequestedProduct[];
  const cross_match_units = db
    .prepare("SELECT * FROM cross_match_units WHERE request_id = ? ORDER BY id ASC")
    .all(row.id) as CrossMatchUnit[];

  return {
    ...row,
    doc_number: row.doc_number || "ZMHL/IMH/F 5.4-018",
    is_emergency: Boolean(row.is_emergency),
    prev_transfusions: Boolean(row.prev_transfusions),
    prev_pregnancies: Boolean(row.prev_pregnancies),
    transfusion_reaction: Boolean(row.transfusion_reaction),
    products,
    cross_match_units,
  };
}

function getById(id: string): TransfusionRequest | null {
  const row = db.prepare("SELECT * FROM transfusion_requests WHERE id = ?").get(id) as DbRequestRow | undefined;
  return row ? hydrate(row) : null;
}

function getDeadlineStatus(): string {
  const setting = db.prepare("SELECT value FROM hospital_settings WHERE key = 'daily_pickup_deadline'").get() as
    | { value: string }
    | undefined;
  const cutoff = setting?.value || "14:00";
  const [h, m] = cutoff.split(":").map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  const diffMin = Math.round((target.getTime() - now.getTime()) / 60000);
  if (diffMin < 0) return `Past Cutoff (${cutoff})`;
  if (diffMin <= 30) return `Urgent: ${diffMin}m left`;
  return `On Time (${cutoff})`;
}

export function createRequestsRouter(io: Server): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const rows = db
      .prepare("SELECT * FROM transfusion_requests ORDER BY is_emergency DESC, created_at DESC")
      .all() as DbRequestRow[];
    res.json(rows.map(hydrate));
  });

  router.post("/", (req, res) => {
    const b = req.body;
    const products: RequestedProduct[] = Array.isArray(b.products) ? b.products : [];
    if (!b.patient_name || !b.ward || !b.diagnosis || !b.requesting_doctor_name || products.length === 0) {
      res.status(400).json({ error: "Patient Name, Ward, Diagnosis, Doctor, and at least 1 Blood Product are required." });
      return;
    }

    const hospital = (
      db.prepare("SELECT value FROM hospital_settings WHERE key = 'hospital_name'").get() as { value: string } | undefined
    )?.value;
    const id = randomUUID();
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);

    db.transaction(() => {
      const maxRow = db
        .prepare("SELECT COALESCE(MAX(CAST(SUBSTR(request_code, -4) AS INTEGER)), 0) as maxNum FROM transfusion_requests")
        .get() as { maxNum: number };
      const code = `REQ-${new Date().getFullYear()}-${String(maxRow.maxNum + 1).padStart(4, "0")}`;

      db.prepare(
        `INSERT INTO transfusion_requests (
          id, request_code, hospital_name, is_emergency, request_date, pickup_deadline_status, status,
          patient_name, age_or_dob, sex, ward, hospital_no, address_woreda, address_kebele, address_house_no,
          diagnosis, blood_group, prev_transfusions, prev_transfusions_details, prev_pregnancies, prev_pregnancies_details,
          reason_for_transfusion, requesting_doctor_name, doctor_signature_b64,
          doc_number, copy_no, time_sample_collected, ai_recommended_summary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id, code, b.hospital_name || hospital || "Zewditu Memorial Hospital", b.is_emergency ? 1 : 0,
        b.request_date || today, getDeadlineStatus(),
        b.patient_name, b.age_or_dob || "", b.sex || "M", b.ward, b.hospital_no || "",
        b.address_woreda || "", b.address_kebele || "", b.address_house_no || "",
        b.diagnosis, b.blood_group || "Unknown", b.prev_transfusions ? 1 : 0, b.prev_transfusions_details || "",
        b.prev_pregnancies ? 1 : 0, b.prev_pregnancies_details || "", b.reason_for_transfusion || "",
        b.requesting_doctor_name, b.doctor_signature_b64 || "",
        b.doc_number || "ZMHL/IMH/F 5.4-018", b.copy_no || "1", b.time_sample_collected || "",
        b.ai_recommended_summary || "", nowIso
      );

      const insProd = db.prepare(
        "INSERT INTO requested_products (request_id, product_type, units_requested, date_required, time_required) VALUES (?, ?, ?, ?, ?)"
      );
      for (const p of products) {
        insProd.run(id, p.product_type, Number(p.units_requested) || 1, p.date_required || today, p.time_required || "ASAP");
      }
    })();

    const full = getById(id)!;
    io.emit("request:created", full);
    res.status(201).json(full);
  });

  router.patch("/:id/status", (req, res) => {
    const id = String(req.params.id);
    const existing = getById(id);
    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const { status, lab_technician_name, lab_technician_signature_b64, date_of_issue } = req.body;
    const now = new Date();
    const isRel = status === "Ready for Pickup" || status === "Issued";
    const issueDate =
      status === "Issued" ? date_of_issue || existing.date_of_issue || now.toISOString().slice(0, 10) : existing.date_of_issue;

    db.prepare(
      `UPDATE transfusion_requests SET status = ?,
        lab_technician_name = COALESCE(NULLIF(?, ''), lab_technician_name),
        lab_technician_signature_b64 = COALESCE(NULLIF(?, ''), lab_technician_signature_b64),
        lab_confirmed_at = ?, time_result_released = ?, date_of_issue = ? WHERE id = ?`
    ).run(
      status, lab_technician_name || "", lab_technician_signature_b64 || "",
      isRel ? now.toISOString() : existing.lab_confirmed_at,
      isRel && !existing.time_result_released ? now.toTimeString().slice(0, 5) : existing.time_result_released,
      issueDate, id
    );

    const updated = getById(id)!;
    io.emit("request:updated", updated);
    res.json(updated);
  });

  router.patch("/:id/crossmatch-sheet", (req, res) => {
    const id = String(req.params.id);
    const ex = getById(id);
    if (!ex) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const b = req.body;

    db.prepare(
      `UPDATE transfusion_requests SET copy_no=?, time_sample_collected=?, time_result_released=?, date_of_issue=?,
       emergency_xm_result=?, emergency_xm_done_by=?, emergency_xm_reviewed_by=?, emergency_xm_date=?,
       tube_xm_result=?, tube_xm_done_by=?, tube_xm_reviewed_by=?, tube_xm_date=?, tube_xm_comment=? WHERE id=?`
    ).run(
      b.copy_no ?? ex.copy_no, b.time_sample_collected ?? ex.time_sample_collected,
      b.time_result_released ?? ex.time_result_released, b.date_of_issue ?? ex.date_of_issue,
      b.emergency_xm_result ?? ex.emergency_xm_result, b.emergency_xm_done_by ?? ex.emergency_xm_done_by,
      b.emergency_xm_reviewed_by ?? ex.emergency_xm_reviewed_by, b.emergency_xm_date ?? ex.emergency_xm_date,
      b.tube_xm_result ?? ex.tube_xm_result, b.tube_xm_done_by ?? ex.tube_xm_done_by,
      b.tube_xm_reviewed_by ?? ex.tube_xm_reviewed_by, b.tube_xm_date ?? ex.tube_xm_date, b.tube_xm_comment ?? ex.tube_xm_comment, id
    );

    const updated = getById(id)!;
    io.emit("request:updated", updated);
    res.json(updated);
  });

  // FRM-INF-MED-01 Page 2 of 2: Ward Nurse Transfusion Administration & Reaction Record
  router.patch("/:id/transfusion-record", (req, res) => {
    const id = String(req.params.id);
    const ex = getById(id);
    if (!ex) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const b = req.body;

    db.prepare(
      `UPDATE transfusion_requests SET
        status = 'Transfused',
        transfusion_date = ?,
        transfusion_start_time = ?,
        transfusion_end_time = ?,
        transfusing_nurse_name = ?,
        nurse_signature_b64 = ?,
        transfusion_reaction = ?,
        transfusion_reaction_details = ?
       WHERE id = ?`
    ).run(
      b.transfusion_date || new Date().toISOString().slice(0, 10),
      b.transfusion_start_time || "",
      b.transfusion_end_time || "",
      b.transfusing_nurse_name || "",
      b.nurse_signature_b64 || "",
      b.transfusion_reaction ? 1 : 0,
      b.transfusion_reaction_details || "",
      id
    );

    const updated = getById(id)!;
    io.emit("request:updated", updated);
    res.json(updated);
  });

  router.post("/:id/cross-match", (req, res) => {
    const id = String(req.params.id);
    const ex = getById(id);
    if (!ex) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const b = req.body;

    db.prepare(
      `INSERT INTO cross_match_units (request_id, unit_number, blood_group, blood_bag_exp, immediate_spin,
       complete_cross_match_coombs, match_date, cross_matched_by, technician_signature_b64)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id, b.unit_number || "", b.blood_group || ex.blood_group, b.blood_bag_exp || "",
      b.immediate_spin || "Compatible", b.complete_cross_match_coombs || "Compatible",
      b.match_date || new Date().toISOString().slice(0, 10), b.cross_matched_by || "", b.technician_signature_b64 || ""
    );

    if (ex.status === "Pending") {
      db.prepare("UPDATE transfusion_requests SET status = 'Cross-Matching' WHERE id = ?").run(id);
    }

    const updated = getById(id)!;
    io.emit("request:updated", updated);
    res.status(201).json(updated);
  });

  router.delete("/:id", (req, res) => {
    const id = String(req.params.id);
    const info = db.prepare("DELETE FROM transfusion_requests WHERE id = ?").run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    io.emit("request:deleted", id);
    res.json({ deleted: id });
  });

  router.delete("/", (_req, res) => {
    db.prepare("DELETE FROM transfusion_requests").run();
    io.emit("requests:cleared");
    res.json({ cleared: true });
  });

  return router;
}