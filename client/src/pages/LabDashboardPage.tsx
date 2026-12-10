import { useEffect, useRef, useState } from "react";
import SignaturePad from "../components/SignaturePad";
import StatusBadge from "../components/StatusBadge";
import {
  addCrossMatchUnit,
  clearAllRequests,
  deleteRequest,
  updateCrossmatchSheet,
  updateRequestStatus,
} from "../services/api";
import type { RequestStatus, TransfusionRequest } from "../types/transfusion";

const inputCls =
  "w-full border border-[#c4cdd5] rounded px-2 py-1.5 text-xs bg-white focus:outline-none focus:border-[#2c6693]";

function playEmergencyTone() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.28].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(880, ctx.currentTime + offset);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.24);
    });
  } catch { /* ignore */ }
}

export default function LabDashboardPage({ requests }: { requests: TransfusionRequest[] }) {
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState<"ALL" | RequestStatus>("ALL");
  const [sound, setSound] = useState(true);
  const seenEmergency = useRef<Set<string>>(new Set());
  const readyRef = useRef(false);

  const [sheet, setSheet] = useState({
    copy_no: "1",
    time_sample_collected: "",
    time_result_released: "",
    date_of_issue: "",
    emergency_xm_result: "",
    emergency_xm_done_by: "",
    emergency_xm_reviewed_by: "",
    emergency_xm_date: "",
    tube_xm_result: "",
    tube_xm_done_by: "",
    tube_xm_reviewed_by: "",
    tube_xm_date: "",
    tube_xm_comment: "",
  });

  const [bag, setBag] = useState({
    unit_number: "",
    blood_group: "O+",
    blood_bag_exp: "",
    immediate_spin: "Compatible" as "Compatible" | "Incompatible" | "N/A",
    coombs: "Compatible" as "Compatible" | "Incompatible" | "Pending",
  });

  const [techName, setTechName] = useState("Lab Tech Selamawit");
  const [techSig, setTechSig] = useState("");
  const [msg, setMsg] = useState<{ type: "err" | "ok"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = requests.filter((r) => (filter === "ALL" ? true : r.status === filter));
  const active = requests.find((r) => r.id === selectedId) || filtered[0] || null;
  const pendingEmerg = requests.filter((r) => r.is_emergency && r.status === "Pending").length;
  const reactionCount = requests.filter((r) => r.transfusion_reaction).length;

  useEffect(() => {
    if (!readyRef.current) {
      requests.forEach((r) => r.is_emergency && seenEmergency.current.add(r.id));
      readyRef.current = true;
    } else {
      const hasNew = requests.some((r) => r.is_emergency && r.status === "Pending" && !seenEmergency.current.has(r.id));
      requests.forEach((r) => r.is_emergency && seenEmergency.current.add(r.id));
      if (hasNew && sound) playEmergencyTone();
    }
    if (!selectedId && requests.length > 0) setSelectedId(requests[0].id);
  }, [requests, sound, selectedId]);

  useEffect(() => {
    if (!active) return;
    const today = new Date().toISOString().slice(0, 10);
    setSheet({
      copy_no: active.copy_no || "1",
      time_sample_collected: active.time_sample_collected || "",
      time_result_released: active.time_result_released || "",
      date_of_issue: active.date_of_issue || today,
      emergency_xm_result: active.emergency_xm_result || "",
      emergency_xm_done_by: active.emergency_xm_done_by || "",
      emergency_xm_reviewed_by: active.emergency_xm_reviewed_by || "",
      emergency_xm_date: active.emergency_xm_date || today,
      tube_xm_result: active.tube_xm_result || "",
      tube_xm_done_by: active.tube_xm_done_by || "",
      tube_xm_reviewed_by: active.tube_xm_reviewed_by || "",
      tube_xm_date: active.tube_xm_date || today,
      tube_xm_comment: active.tube_xm_comment || "",
    });
    setBag((b) => ({ ...b, blood_group: active.blood_group === "Unknown" ? "O+" : active.blood_group }));
    setMsg(null);
  }, [active?.id]);

  async function saveSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    setSaving(true);
    setMsg(null);
    try {
      await updateCrossmatchSheet(active.id, sheet);
      setMsg({ type: "ok", text: "Lab Crossmatch & Issue Sheet saved." });
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Save failed" });
    } finally {
      setSaving(false);
    }
  }

  async function addBag(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !bag.unit_number.trim() || !bag.blood_bag_exp) {
      return setMsg({ type: "err", text: "Blood Bag No. and Expiration Date are required." });
    }
    setSaving(true);
    setMsg(null);
    try {
      await addCrossMatchUnit(active.id, {
        unit_number: bag.unit_number.trim(),
        blood_group: bag.blood_group,
        blood_bag_exp: bag.blood_bag_exp,
        immediate_spin: bag.immediate_spin,
        complete_cross_match_coombs: bag.coombs,
        match_date: new Date().toISOString().slice(0, 10),
        cross_matched_by: techName,
        technician_signature_b64: techSig,
      });
      setBag((b) => ({ ...b, unit_number: "" }));
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Failed to add unit" });
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(status: RequestStatus) {
    if (!active) return;
    if ((status === "Ready for Pickup" || status === "Issued") && !techSig && !active.lab_technician_signature_b64) {
      return setMsg({ type: "err", text: "Lab Technician signature is required to release blood." });
    }
    setSaving(true);
    try {
      await updateRequestStatus(active.id, {
        status,
        lab_technician_name: techName,
        lab_technician_signature_b64: techSig,
        date_of_issue: sheet.date_of_issue,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteOne(id: string, code: string) {
    if (!window.confirm(`Delete order ${code}?`)) return;
    await deleteRequest(id);
  }

  async function handleClearAll() {
    if (!window.confirm(`Clear all ${requests.length} orders from the database?`)) return;
    await clearAllRequests();
    setSelectedId("");
  }

  return (
    <div className="space-y-4">
      {pendingEmerg > 0 && (
        <div className="bg-[#c62828] text-white rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 animate-pulse">
          <span className="text-sm font-bold uppercase">* EMERGENCY BLOOD REQUEST ALERT ({pendingEmerg} PENDING)</span>
          <button type="button" onClick={playEmergencyTone} className="px-3 py-1 bg-white text-[#c62828] rounded text-xs font-bold uppercase cursor-pointer">
            Test Tone
          </button>
        </div>
      )}

      {reactionCount > 0 && (
        <div className="bg-red-950 text-red-100 border border-red-700 rounded px-4 py-2 text-xs font-bold uppercase">
          HEMOVIGILANCE ALERT: {reactionCount} Transfusion Reaction Event(s) reported by Ward Nurse. Review flagged records below.
        </div>
      )}

      <div className="bg-white border border-[#d5dde5] rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "Pending", "Cross-Matching", "Ready for Pickup", "Issued", "Transfused"] as const).map((st) => (
            <button key={st} type="button" onClick={() => setFilter(st)} className={`px-3 py-1 rounded text-xs font-bold uppercase border cursor-pointer ${filter === st ? "bg-[#2c6693] text-white border-[#2c6693]" : "bg-[#f3f5f7] text-slate-700 border-[#c4cdd5]"}`}>
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} className="accent-[#2c6693]" />
            Audio Alert
          </label>
          {requests.length > 0 && (
            <button type="button" onClick={handleClearAll} className="px-3 py-1 rounded border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold uppercase cursor-pointer">
              Clear All ({requests.length})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white border border-[#d5dde5] rounded shadow-sm p-3.5 space-y-2 max-h-[82vh] overflow-y-auto">
          <h3 className="text-xs font-bold uppercase text-[#2c6693] border-b border-[#e5eaef] pb-2">
            Incoming Requests ({filtered.length})
          </h3>
          {filtered.length === 0 && <p className="text-xs text-slate-500 text-center py-8">Queue is empty.</p>}
          {filtered.map((r) => (
            <div key={r.id} className={`rounded border p-2.5 ${active?.id === r.id ? "border-[#2c6693] bg-[#eef4f8]" : r.is_emergency && r.status === "Pending" ? "border-red-500 bg-red-50" : "border-[#d5dde5] bg-white"}`}>
              <div className="flex items-center justify-between gap-1 mb-1">
                <button type="button" onClick={() => setSelectedId(r.id)} className="font-mono text-xs font-bold text-[#2c6693] hover:underline cursor-pointer">
                  {r.request_code}
                </button>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={r.status} isEmergency={r.is_emergency} hasReaction={r.transfusion_reaction} />
                  <button type="button" onClick={() => handleDeleteOne(r.id, r.request_code)} className="px-1.5 py-0.5 text-[10px] font-bold rounded border border-red-300 text-red-700 hover:bg-red-100 cursor-pointer">
                    Del
                  </button>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedId(r.id)} className="w-full text-left cursor-pointer">
                <p className="font-bold text-sm text-slate-900">{r.patient_name} — <span className="text-[#c62828]">{r.blood_group}</span></p>
                <p className="text-xs text-slate-600">{r.ward} • MRN: {r.hospital_no || "N/A"}</p>
                <p className="text-xs text-slate-700 mt-0.5">{r.products.map((p) => `${p.units_requested}x ${p.product_type}`).join(", ")}</p>
              </button>
            </div>
          ))}
        </div>

        <div className="lg:col-span-8 bg-white border border-[#d5dde5] rounded shadow-sm p-5">
          {!active ? (
            <p className="text-sm text-slate-500 text-center py-12">Select a blood request from the queue.</p>
          ) : (
            <div className="space-y-4">
              <div className="border-b border-[#e5eaef] pb-3 flex flex-wrap justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#2c6693]">{active.request_code}</span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#f3f5f7] border border-[#d5dde5]">Doc: {active.doc_number}</span>
                    <StatusBadge status={active.status} isEmergency={active.is_emergency} hasReaction={active.transfusion_reaction} />
                  </div>
                  <h3 className="text-lg font-bold mt-1">{active.patient_name} ({active.age_or_dob}, {active.sex})</h3>
                  <p className="text-xs text-slate-600">{active.ward} • MRN: {active.hospital_no || "N/A"} • Group: <strong>{active.blood_group}</strong> • Dx: {active.diagnosis}</p>
                </div>
                {active.doctor_signature_b64 && (
                  <div className="border border-[#d5dde5] rounded p-1 bg-[#f8fafc] text-center">
                    <img src={active.doctor_signature_b64} alt="Doctor Signature" className="h-10 w-28 object-contain bg-white" />
                    <p className="text-[10px] font-semibold text-slate-600">{active.requesting_doctor_name}</p>
                  </div>
                )}
              </div>

              {/* Completed Bedside Nurse Record Summary (FRM-INF-MED-01 Page 2 of 2) */}
              {active.transfusing_nurse_name && (
                <div className={`border rounded p-3 text-xs space-y-1 ${active.transfusion_reaction ? "bg-red-50 border-red-500 text-red-900" : "bg-teal-50 border-teal-400 text-teal-950"}`}>
                  <p className="font-bold uppercase">
                    Ward Bedside Transfusion Record (FRM-INF-MED-01 Page 2 of 2)
                  </p>
                  <p>
                    Nurse: <strong>{active.transfusing_nurse_name}</strong> • Date: {active.transfusion_date} • Start: {active.transfusion_start_time} • End: {active.transfusion_end_time || "In progress"}
                  </p>
                  <p className="font-semibold">
                    Reaction / Events: {active.transfusion_reaction ? `YES — ${active.transfusion_reaction_details}` : "No adverse reaction reported"}
                  </p>
                </div>
              )}

              {msg && (
                <div className={`p-2 rounded border text-xs font-semibold ${msg.type === "err" ? "bg-red-50 border-red-400 text-red-800" : "bg-emerald-50 border-emerald-400 text-emerald-900"}`}>
                  {msg.text}
                </div>
              )}

              <form onSubmit={saveSheet} className="border border-[#d5dde5] rounded p-3.5 bg-[#f8fafc] space-y-3 text-xs">
                <div className="flex flex-wrap justify-between items-center border-b border-[#e5eaef] pb-2">
                  <span className="font-bold uppercase text-[#2c6693]">Zewditu Crossmatch & Issue Sheet (ZMHL/IMH/F 5.4-018 & FRM-INF-MED-01)</span>
                  <span className="text-[11px] text-slate-500">A.A / Kirkos Sub City W-7 • Tel. 0115-51 80 85</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="font-semibold block mb-1">Copy No.</label>
                    <input value={sheet.copy_no} onChange={(e) => setSheet({ ...sheet, copy_no: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Sample Collected</label>
                    <input type="time" value={sheet.time_sample_collected} onChange={(e) => setSheet({ ...sheet, time_sample_collected: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Result Released</label>
                    <div className="flex gap-1">
                      <input type="time" value={sheet.time_result_released} onChange={(e) => setSheet({ ...sheet, time_result_released: e.target.value })} className={inputCls} />
                      <button type="button" onClick={() => setSheet({ ...sheet, time_result_released: new Date().toTimeString().slice(0, 5) })} className="px-2 border border-[#c4cdd5] rounded bg-white font-bold cursor-pointer">Now</button>
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Date of Issue (Pg 1)</label>
                    <input type="date" value={sheet.date_of_issue} onChange={(e) => setSheet({ ...sheet, date_of_issue: e.target.value })} className={inputCls} />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-white border border-[#d5dde5] rounded p-2.5 space-y-2">
                    <p className="font-bold uppercase text-slate-800">Emergency Crossmatch</p>
                    <select value={sheet.emergency_xm_result} onChange={(e) => setSheet({ ...sheet, emergency_xm_result: e.target.value })} className={inputCls}>
                      <option value="">-- Result --</option>
                      <option>Compatible</option><option>Incompatible</option><option>Not Performed</option>
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input placeholder="Test done by" value={sheet.emergency_xm_done_by} onChange={(e) => setSheet({ ...sheet, emergency_xm_done_by: e.target.value })} className={inputCls} />
                      <input type="date" value={sheet.emergency_xm_date} onChange={(e) => setSheet({ ...sheet, emergency_xm_date: e.target.value })} className={inputCls} />
                    </div>
                    <input placeholder="Reviewed by" value={sheet.emergency_xm_reviewed_by} onChange={(e) => setSheet({ ...sheet, emergency_xm_reviewed_by: e.target.value })} className={inputCls} />
                  </div>

                  <div className="bg-white border border-[#d5dde5] rounded p-2.5 space-y-2">
                    <p className="font-bold uppercase text-slate-800">Test Tube Method</p>
                    <select value={sheet.tube_xm_result} onChange={(e) => setSheet({ ...sheet, tube_xm_result: e.target.value })} className={inputCls}>
                      <option value="">-- Result --</option>
                      <option>Compatible</option><option>Incompatible</option><option>Pending</option>
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input placeholder="Test done by" value={sheet.tube_xm_done_by} onChange={(e) => setSheet({ ...sheet, tube_xm_done_by: e.target.value })} className={inputCls} />
                      <input type="date" value={sheet.tube_xm_date} onChange={(e) => setSheet({ ...sheet, tube_xm_date: e.target.value })} className={inputCls} />
                    </div>
                    <input placeholder="Reviewed by" value={sheet.tube_xm_reviewed_by} onChange={(e) => setSheet({ ...sheet, tube_xm_reviewed_by: e.target.value })} className={inputCls} />
                    <input placeholder="Comment" value={sheet.tube_xm_comment} onChange={(e) => setSheet({ ...sheet, tube_xm_comment: e.target.value })} className={inputCls} />
                  </div>
                </div>

                <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-[#2c6693] text-white font-bold uppercase cursor-pointer">
                  Save Crossmatch & Issue Sheet
                </button>
              </form>

              <div className="space-y-2">
                <table className="w-full text-left text-xs border border-[#d5dde5] border-collapse">
                  <thead className="bg-[#f3f5f7] text-slate-700 uppercase">
                    <tr>
                      <th className="p-2 border-b border-[#d5dde5]">Bag No.</th>
                      <th className="p-2 border-b border-[#d5dde5]">Group</th>
                      <th className="p-2 border-b border-[#d5dde5]">Exp.</th>
                      <th className="p-2 border-b border-[#d5dde5]">Imm. Spin</th>
                      <th className="p-2 border-b border-[#d5dde5]">Coombs</th>
                      <th className="p-2 border-b border-[#d5dde5]">By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {active.cross_match_units.length === 0 ? (
                      <tr><td colSpan={6} className="p-3 text-center text-slate-500">No blood bags assigned yet.</td></tr>
                    ) : (
                      active.cross_match_units.map((u, idx) => (
                        <tr key={u.id ?? idx} className="border-b border-[#eef2f5]">
                          <td className="p-2 font-mono font-bold">{u.unit_number}</td>
                          <td className="p-2 font-bold">{u.blood_group}</td>
                          <td className="p-2">{u.blood_bag_exp}</td>
                          <td className="p-2">{u.immediate_spin}</td>
                          <td className="p-2">{u.complete_cross_match_coombs}</td>
                          <td className="p-2">{u.cross_matched_by}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                <form onSubmit={addBag} className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-[#f8fafc] border border-[#d5dde5] rounded p-2.5">
                  <input placeholder="Bag No." value={bag.unit_number} onChange={(e) => setBag({ ...bag, unit_number: e.target.value })} className={inputCls} />
                  <select value={bag.blood_group} onChange={(e) => setBag({ ...bag, blood_group: e.target.value })} className={inputCls}>
                    {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => <option key={g}>{g}</option>)}
                  </select>
                  <input type="date" value={bag.blood_bag_exp} onChange={(e) => setBag({ ...bag, blood_bag_exp: e.target.value })} className={inputCls} />
                  <select value={bag.immediate_spin} onChange={(e) => setBag({ ...bag, immediate_spin: e.target.value as "Compatible" | "Incompatible" | "N/A" })} className={inputCls}>
                    <option value="Compatible">Spin: Compat</option>
                    <option value="Incompatible">Spin: Incompat</option>
                    <option value="N/A">Spin: N/A</option>
                  </select>
                  <select value={bag.coombs} onChange={(e) => setBag({ ...bag, coombs: e.target.value as "Compatible" | "Incompatible" | "Pending" })} className={inputCls}>
                    <option value="Compatible">Coombs: Compat</option>
                    <option value="Pending">Coombs: Pending</option>
                    <option value="Incompatible">Coombs: Incompat</option>
                  </select>
                  <button type="submit" disabled={saving} className="px-2 py-1.5 rounded bg-[#2c6693] text-white text-xs font-bold uppercase cursor-pointer">
                    + Add Bag
                  </button>
                </form>
              </div>

              <div className="border-t border-[#e5eaef] pt-3 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Lab Technician Name</label>
                    <input value={techName} onChange={(e) => setTechName(e.target.value)} className={inputCls} />
                  </div>
                  {active.lab_confirmed_at && (
                    <p className="text-xs font-semibold text-emerald-800">
                      Confirmed: {new Date(active.lab_confirmed_at).toLocaleString()}
                    </p>
                  )}
                </div>

                <SignaturePad label="Blood Bank Technician Signature" value={techSig} onChange={setTechSig} />

                <div className="flex flex-wrap gap-2">
                  {(["Pending", "Cross-Matching", "Ready for Pickup", "Issued"] as RequestStatus[]).map((st) => (
                    <button key={st} type="button" disabled={saving} onClick={() => setStatus(st)} className={`px-3 py-1.5 rounded text-xs font-bold uppercase border cursor-pointer ${active.status === st ? "bg-emerald-700 text-white border-emerald-800" : "bg-white text-slate-800 border-[#c4cdd5] hover:bg-slate-100"}`}>
                      Set: {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}