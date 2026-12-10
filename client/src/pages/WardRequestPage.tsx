import { useState } from "react";
import SignaturePad from "../components/SignaturePad";
import StatusBadge from "../components/StatusBadge";
import { createRequest, saveTransfusionRecord } from "../services/api";
import type { BloodGroup, HospitalSettings, ProductType, TransfusionRequest } from "../types/transfusion";

const BLOOD_GROUPS: BloodGroup[] = ["Unknown", "O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
const PRODUCTS: ProductType[] = ["Whole Blood", "PRBC", "Platelets", "FFP"];
const WARDS = ["Surgical Ward", "Operating Theatre (OR)", "Obstetrics / Maternity", "Emergency / ER", "Medical Ward", "ICU", "Medical A", "Pediatrics"];

const nowHHMM = () => new Date().toTimeString().slice(0, 5);
const todayISO = () => new Date().toISOString().slice(0, 10);

const defaultProducts = (cutoff: string) => ({
  "Whole Blood": { selected: false, units: 1, date: todayISO(), time: cutoff },
  PRBC: { selected: true, units: 2, date: todayISO(), time: cutoff },
  Platelets: { selected: false, units: 4, date: todayISO(), time: cutoff },
  FFP: { selected: false, units: 2, date: todayISO(), time: cutoff },
});

const inputCls = "w-full border border-[#c4cdd5] rounded px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:border-[#2c6693]";
const labelCls = "block text-xs font-semibold text-slate-700 mb-1";

export default function WardRequestPage({ settings, requests }: { settings: HospitalSettings; requests: TransfusionRequest[] }) {
  const [form, setForm] = useState({
    is_emergency: false, request_date: todayISO(), copy_no: "1",
    patient_name: "", age_or_dob: "", sex: "F" as "M" | "F", ward: "Surgical Ward", hospital_no: "",
    address_woreda: "", address_kebele: "", address_house_no: "",
    diagnosis: "", reason_for_transfusion: "", blood_group: "Unknown" as BloodGroup, time_sample_collected: nowHHMM(),
    prev_transfusions: false, prev_transfusions_details: "",
    prev_pregnancies: false, prev_pregnancies_details: "",
    requesting_doctor_name: "Dr. Bruck Kahsay",
  });
  const [doctorSig, setDoctorSig] = useState("");
  const [products, setProducts] = useState(() => defaultProducts(settings.daily_pickup_deadline));
  const [msg, setMsg] = useState<{ type: "err" | "ok"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // FRM-INF-MED-01 Page 2 of 2: Bedside Nurse Record state
  const [nurseTarget, setNurseTarget] = useState<TransfusionRequest | null>(null);
  const [nurseForm, setNurseForm] = useState({
    transfusion_date: todayISO(),
    transfusion_start_time: nowHHMM(),
    transfusion_end_time: "",
    transfusing_nurse_name: "",
    transfusion_reaction: false,
    transfusion_reaction_details: "",
  });
  const [nurseSig, setNurseSig] = useState("");
  const [nurseMsg, setNurseMsg] = useState("");

  const setField = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  function resetAll(clearMsg = true) {
    setForm({
      is_emergency: false, request_date: todayISO(), copy_no: "1",
      patient_name: "", age_or_dob: "", sex: "F", ward: "Surgical Ward", hospital_no: "",
      address_woreda: "", address_kebele: "", address_house_no: "",
      diagnosis: "", reason_for_transfusion: "", blood_group: "Unknown", time_sample_collected: nowHHMM(),
      prev_transfusions: false, prev_transfusions_details: "",
      prev_pregnancies: false, prev_pregnancies_details: "",
      requesting_doctor_name: form.requesting_doctor_name,
    });
    setProducts(defaultProducts(settings.daily_pickup_deadline));
    setDoctorSig("");
    if (clearMsg) setMsg(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const chosen = PRODUCTS.filter((t) => products[t].selected && products[t].units > 0).map((t) => ({
      product_type: t, units_requested: products[t].units,
      date_required: products[t].date, time_required: form.is_emergency ? "STAT" : products[t].time,
    }));
    if (chosen.length === 0) return setMsg({ type: "err", text: "Select at least one blood product." });
    if (!doctorSig) return setMsg({ type: "err", text: "Doctor digital signature is required." });

    setSaving(true);
    try {
      const created = await createRequest({
        ...form, hospital_name: settings.hospital_name, doc_number: "ZMHL/IMH/F 5.4-018",
        doctor_signature_b64: doctorSig, products: chosen,
      });
      setMsg({ type: "ok", text: `Request ${created.request_code} sent to Blood Bank (${created.pickup_deadline_status}).` });
      resetAll(false);
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Failed to submit" });
    } finally {
      setSaving(false);
    }
  }

  function openNurseModal(r: TransfusionRequest) {
    setNurseTarget(r);
    setNurseForm({
      transfusion_date: r.transfusion_date || todayISO(),
      transfusion_start_time: r.transfusion_start_time || nowHHMM(),
      transfusion_end_time: r.transfusion_end_time || "",
      transfusing_nurse_name: r.transfusing_nurse_name || "",
      transfusion_reaction: r.transfusion_reaction || false,
      transfusion_reaction_details: r.transfusion_reaction_details || "",
    });
    setNurseSig(r.nurse_signature_b64 || "");
    setNurseMsg("");
  }

  async function handleNurseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nurseTarget) return;
    if (!nurseForm.transfusing_nurse_name.trim()) return setNurseMsg("Name of Transfusing Nurse is required.");
    if (!nurseSig) return setNurseMsg("Nurse digital signature is required.");
    if (nurseForm.transfusion_reaction && !nurseForm.transfusion_reaction_details.trim()) {
      return setNurseMsg("Please specify the transfusion reaction / event details.");
    }

    setSaving(true);
    setNurseMsg("");
    try {
      await saveTransfusionRecord(nurseTarget.id, { ...nurseForm, nurse_signature_b64: nurseSig });
      setNurseTarget(null);
    } catch (err) {
      setNurseMsg(err instanceof Error ? err.message : "Failed to save record");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="bg-white border border-[#d5dde5] rounded shadow-sm p-5 space-y-4">
        <div className="border-b border-[#e5eaef] pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2c6693]">
              Addis Ababa City Administration Health Bureau • ZMHL/IMH/F 5.4-018
            </p>
            <h2 className="text-lg font-bold text-slate-900">
              {settings.hospital_name} — Ward Blood Transfusion Request
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input type="date" value={form.request_date} onChange={(e) => setField("request_date", e.target.value)} className="border border-[#c4cdd5] rounded px-2 py-1" />
            <input value={form.copy_no} onChange={(e) => setField("copy_no", e.target.value)} title="Copy No." className="border border-[#c4cdd5] rounded px-2 py-1 w-12 text-center" />
            <button type="button" onClick={() => resetAll(true)} className="px-3 py-1 rounded border border-[#c4cdd5] bg-[#f3f5f7] hover:bg-slate-200 font-semibold cursor-pointer">
              Reset Form
            </button>
          </div>
        </div>

        <label className={`flex items-center justify-between p-2.5 rounded border cursor-pointer ${form.is_emergency ? "bg-red-50 border-red-600 text-red-900" : "bg-[#f8fafc] border-[#d5dde5]"}`}>
          <span className="flex items-center gap-2.5 text-sm font-bold">
            <input type="checkbox" checked={form.is_emergency} onChange={(e) => setField("is_emergency", e.target.checked)} className="w-4 h-4 accent-red-700" />
            * INDICATE IF EMERGENCY (STAT / EMERGENCY CROSSMATCH)
          </span>
          {form.is_emergency && <span className="px-2 py-0.5 text-xs font-bold bg-red-700 text-white rounded">PRIORITY: STAT</span>}
        </label>

        {msg && (
          <div className={`p-2.5 rounded border text-sm font-medium ${msg.type === "err" ? "bg-red-50 border-red-400 text-red-800" : "bg-emerald-50 border-emerald-400 text-emerald-900"}`}>
            {msg.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <div className="md:col-span-2">
            <label className={labelCls}>Patient Name *</label>
            <input required value={form.patient_name} onChange={(e) => setField("patient_name", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Age / DOB *</label>
            <input required value={form.age_or_dob} onChange={(e) => setField("age_or_dob", e.target.value)} placeholder="e.g. 57" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Sex *</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(["M", "F"] as const).map((s) => (
                <button key={s} type="button" onClick={() => setField("sex", s)} className={`py-1.5 rounded border text-xs font-bold cursor-pointer ${form.sex === s ? "bg-[#2c6693] text-white border-[#2c6693]" : "bg-white border-[#c4cdd5]"}`}>
                  {s === "M" ? "Male" : "Female"}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelCls}>Ward *</label>
            <select value={form.ward} onChange={(e) => setField("ward", e.target.value)} className={inputCls}>
              {WARDS.map((w) => <option key={w}>{w}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>MRN / Card No. *</label>
            <input required value={form.hospital_no} onChange={(e) => setField("hospital_no", e.target.value)} placeholder="e.g. 881846" className={inputCls} />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <div>
            <label className={labelCls}>Woreda</label>
            <input value={form.address_woreda} onChange={(e) => setField("address_woreda", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Kebele</label>
            <input value={form.address_kebele} onChange={(e) => setField("address_kebele", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>House No.</label>
            <input value={form.address_house_no} onChange={(e) => setField("address_house_no", e.target.value)} className={inputCls} />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Diagnosis / Clinical History *</label>
            <input required value={form.diagnosis} onChange={(e) => setField("diagnosis", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Sample Time</label>
            <div className="flex gap-1">
              <input type="time" value={form.time_sample_collected} onChange={(e) => setField("time_sample_collected", e.target.value)} className={inputCls} />
              <button type="button" onClick={() => setField("time_sample_collected", nowHHMM())} className="px-2 border border-[#c4cdd5] rounded bg-[#f3f5f7] text-xs font-bold cursor-pointer">Now</button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Reason for Transfusion *</label>
            <input required value={form.reason_for_transfusion} onChange={(e) => setField("reason_for_transfusion", e.target.value)} placeholder="e.g. Hb 6.2 g/dL, bleeding" className={inputCls} />
          </div>
          <div className="bg-[#f8fafc] border border-[#d5dde5] rounded p-2 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Previous Transfusions?</span>
              <div className="flex gap-1">
                {[false, true].map((v) => (
                  <button key={String(v)} type="button" onClick={() => setField("prev_transfusions", v)} className={`px-2 py-0.5 rounded border cursor-pointer ${form.prev_transfusions === v ? "bg-[#2c6693] text-white border-[#2c6693]" : "bg-white border-[#c4cdd5]"}`}>
                    {v ? "Yes" : "No"}
                  </button>
                ))}
              </div>
            </div>
            {form.prev_transfusions && <input value={form.prev_transfusions_details} onChange={(e) => setField("prev_transfusions_details", e.target.value)} placeholder="Details / reactions" className={inputCls} />}
          </div>
          <div className="bg-[#f8fafc] border border-[#d5dde5] rounded p-2 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Previous Pregnancies?</span>
              <div className="flex gap-1">
                {[false, true].map((v) => (
                  <button key={String(v)} type="button" onClick={() => setField("prev_pregnancies", v)} className={`px-2 py-0.5 rounded border cursor-pointer ${form.prev_pregnancies === v ? "bg-[#2c6693] text-white border-[#2c6693]" : "bg-white border-[#c4cdd5]"}`}>
                    {v ? "Yes" : "No"}
                  </button>
                ))}
              </div>
            </div>
            {form.prev_pregnancies && <input value={form.prev_pregnancies_details} onChange={(e) => setField("prev_pregnancies_details", e.target.value)} placeholder="Parity / history" className={inputCls} />}
          </div>
        </div>

        <div>
          <label className={labelCls}>Patient Blood Group (Tap)</label>
          <div className="flex flex-wrap gap-1.5">
            {BLOOD_GROUPS.map((bg) => (
              <button key={bg} type="button" onClick={() => setField("blood_group", bg)} className={`px-3 py-1 rounded border text-xs font-bold cursor-pointer ${form.blood_group === bg ? "bg-[#c62828] text-white border-[#c62828]" : "bg-white border-[#c4cdd5] hover:bg-slate-50"}`}>
                {bg}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-[#d5dde5] rounded">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#f3f5f7] text-slate-700 uppercase">
              <tr>
                <th className="p-2 border-b border-[#d5dde5]">Blood Product</th>
                <th className="p-2 border-b border-[#d5dde5]">Units</th>
                <th className="p-2 border-b border-[#d5dde5]">Date Required</th>
                <th className="p-2 border-b border-[#d5dde5]">Time Required</th>
              </tr>
            </thead>
            <tbody>
              {PRODUCTS.map((t) => {
                const p = products[t];
                const setP = (patch: Partial<typeof p>) => setProducts((prev) => ({ ...prev, [t]: { ...prev[t], ...patch } }));
                return (
                  <tr key={t} className={p.selected ? "bg-[#eef4f8]" : "bg-white"}>
                    <td className="p-2 border-b border-[#eef2f5]">
                      <label className="flex items-center gap-2 font-semibold cursor-pointer">
                        <input type="checkbox" checked={p.selected} onChange={(e) => setP({ selected: e.target.checked })} className="accent-[#2c6693]" />
                        {t}
                      </label>
                    </td>
                    <td className="p-2 border-b border-[#eef2f5]">
                      <div className="inline-flex border border-[#c4cdd5] rounded bg-white">
                        <button type="button" disabled={!p.selected} onClick={() => setP({ units: Math.max(1, p.units - 1) })} className="px-2 py-0.5 font-bold disabled:opacity-40 cursor-pointer">-</button>
                        <span className="px-2.5 py-0.5 font-bold">{p.units}</span>
                        <button type="button" disabled={!p.selected} onClick={() => setP({ units: p.units + 1 })} className="px-2 py-0.5 font-bold disabled:opacity-40 cursor-pointer">+</button>
                      </div>
                    </td>
                    <td className="p-2 border-b border-[#eef2f5]">
                      <input type="date" disabled={!p.selected} value={p.date} onChange={(e) => setP({ date: e.target.value })} className="border border-[#c4cdd5] rounded px-2 py-1 bg-white disabled:opacity-40" />
                    </td>
                    <td className="p-2 border-b border-[#eef2f5]">
                      <input disabled={!p.selected || form.is_emergency} value={form.is_emergency ? "STAT" : p.time} onChange={(e) => setP({ time: e.target.value })} className="border border-[#c4cdd5] rounded px-2 py-1 w-24 bg-white disabled:opacity-50" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          <div>
            <label className={labelCls}>Ordering Physician / Doctor *</label>
            <input required value={form.requesting_doctor_name} onChange={(e) => setField("requesting_doctor_name", e.target.value)} className={inputCls} />
          </div>
          <div className="md:col-span-2">
            <SignaturePad label="Ordering Physician Digital Signature" value={doctorSig} onChange={setDoctorSig} required />
          </div>
        </div>

        <button type="submit" disabled={saving} className="w-full py-2.5 rounded bg-[#2c6693] hover:bg-[#235276] text-white font-bold text-sm uppercase tracking-wider cursor-pointer disabled:opacity-50">
          {saving ? "Transmitting to Blood Bank..." : "Sign & Send Blood Request to Blood Bank"}
        </button>
      </form>

      {/* FRM-INF-MED-01 Page 2 of 2: Bedside Nurse Transfusion Record Form */}
      {nurseTarget && (
        <form onSubmit={handleNurseSubmit} className="bg-white border-2 border-[#2c6693] rounded shadow-md p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between border-b border-[#e5eaef] pb-2 gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase text-[#2c6693]">
                FRM-INF-MED-01 (Page 2 of 2) — Bedside Transfusion & Reaction Record
              </p>
              <h3 className="text-base font-bold">
                Unit Transfused To: {nurseTarget.patient_name} • MRN: {nurseTarget.hospital_no} • Age: {nurseTarget.age_or_dob} • Ward: {nurseTarget.ward}
              </h3>
            </div>
            <button type="button" onClick={() => setNurseTarget(null)} className="px-3 py-1 rounded border border-[#c4cdd5] text-xs font-bold cursor-pointer">
              Close
            </button>
          </div>

          {nurseMsg && <div className="p-2 rounded bg-red-50 border border-red-400 text-red-800 text-xs font-semibold">{nurseMsg}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Date</label>
              <input type="date" value={nurseForm.transfusion_date} onChange={(e) => setNurseForm({ ...nurseForm, transfusion_date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Time Start</label>
              <div className="flex gap-1">
                <input type="time" value={nurseForm.transfusion_start_time} onChange={(e) => setNurseForm({ ...nurseForm, transfusion_start_time: e.target.value })} className={inputCls} />
                <button type="button" onClick={() => setNurseForm({ ...nurseForm, transfusion_start_time: nowHHMM() })} className="px-2 border border-[#c4cdd5] rounded bg-[#f3f5f7] text-xs font-bold cursor-pointer">Now</button>
              </div>
            </div>
            <div>
              <label className={labelCls}>Time End</label>
              <div className="flex gap-1">
                <input type="time" value={nurseForm.transfusion_end_time} onChange={(e) => setNurseForm({ ...nurseForm, transfusion_end_time: e.target.value })} className={inputCls} />
                <button type="button" onClick={() => setNurseForm({ ...nurseForm, transfusion_end_time: nowHHMM() })} className="px-2 border border-[#c4cdd5] rounded bg-[#f3f5f7] text-xs font-bold cursor-pointer">Now</button>
              </div>
            </div>
            <div>
              <label className={labelCls}>Name of Transfusing Nurse *</label>
              <input required value={nurseForm.transfusing_nurse_name} onChange={(e) => setNurseForm({ ...nurseForm, transfusing_nurse_name: e.target.value })} placeholder="e.g. Sr Almaz" className={inputCls} />
            </div>
          </div>

          <div className="bg-[#f8fafc] border border-[#d5dde5] rounded p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase text-slate-800">Any Reaction / Events?</span>
              <div className="flex gap-2">
                {[false, true].map((val) => (
                  <button key={String(val)} type="button" onClick={() => setNurseForm({ ...nurseForm, transfusion_reaction: val })} className={`px-3 py-1 rounded border text-xs font-bold cursor-pointer ${nurseForm.transfusion_reaction === val ? (val ? "bg-red-700 text-white border-red-800" : "bg-[#2c6693] text-white border-[#2c6693]") : "bg-white border-[#c4cdd5]"}`}>
                    {val ? "YES (Report Reaction)" : "NO"}
                  </button>
                ))}
              </div>
            </div>
            {nurseForm.transfusion_reaction && (
              <input value={nurseForm.transfusion_reaction_details} onChange={(e) => setNurseForm({ ...nurseForm, transfusion_reaction_details: e.target.value })} placeholder="If Yes, specify symptoms, vitals, and actions taken..." className={inputCls} />
            )}
          </div>

          <SignaturePad label="Transfusing Nurse Digital Signature" value={nurseSig} onChange={setNurseSig} required />

          <button type="submit" disabled={saving} className="px-5 py-2 rounded bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold uppercase cursor-pointer">
            Save Bedside Record & Mark Transfused
          </button>
        </form>
      )}

      {/* Ward Tracker Table */}
      <section className="bg-white border border-[#d5dde5] rounded shadow-sm p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#2c6693] border-b border-[#e5eaef] pb-2 mb-3">
          Zewditu Ward Live Request Tracker ({requests.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#f3f5f7] text-slate-700 uppercase">
              <tr>
                <th className="p-2 border-b border-[#d5dde5]">Code</th>
                <th className="p-2 border-b border-[#d5dde5]">Patient / Ward</th>
                <th className="p-2 border-b border-[#d5dde5]">Products & Bags</th>
                <th className="p-2 border-b border-[#d5dde5]">Status</th>
                <th className="p-2 border-b border-[#d5dde5]">Bedside Nurse (FRM-INF-MED-01)</th>
              </tr>
            </thead>
            <tbody>
              {requests.length === 0 && (
                <tr><td colSpan={5} className="p-4 text-center text-slate-500">No active ward requests.</td></tr>
              )}
              {requests.map((r) => (
                <tr key={r.id} className="border-b border-[#eef2f5]">
                  <td className="p-2 font-mono font-bold">{r.request_code}</td>
                  <td className="p-2"><strong>{r.patient_name}</strong> ({r.ward} • {r.blood_group})</td>
                  <td className="p-2">
                    {r.products.map((p) => `${p.units_requested}x ${p.product_type}`).join(", ")}
                    {r.cross_match_units.length > 0 && ` • Bags: ${r.cross_match_units.map((u) => u.unit_number).join(", ")}`}
                  </td>
                  <td className="p-2"><StatusBadge status={r.status} isEmergency={r.is_emergency} hasReaction={r.transfusion_reaction} /></td>
                  <td className="p-2">
                    <button type="button" onClick={() => openNurseModal(r)} className="px-2.5 py-1 rounded border border-[#2c6693] text-[#2c6693] hover:bg-[#eef4f8] font-bold cursor-pointer">
                      {r.status === "Transfused" ? "View / Edit Nurse Record" : "Record Transfusion"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}