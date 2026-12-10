import type { CrossMatchUnit, HospitalSettings, RequestStatus, TransfusionRequest } from "../types/transfusion";

export const SERVER_URL =
  import.meta.env.VITE_SERVER_URL || `http://${window.location.hostname}:3000`;

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const fetchRequests = () => requestJson<TransfusionRequest[]>(`${SERVER_URL}/api/requests`);

export const createRequest = (payload: Record<string, unknown>) =>
  requestJson<TransfusionRequest>(`${SERVER_URL}/api/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const updateRequestStatus = (
  id: string,
  payload: { status: RequestStatus; lab_technician_name?: string; lab_technician_signature_b64?: string; date_of_issue?: string }
) =>
  requestJson<TransfusionRequest>(`${SERVER_URL}/api/requests/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const updateCrossmatchSheet = (id: string, payload: Record<string, string>) =>
  requestJson<TransfusionRequest>(`${SERVER_URL}/api/requests/${id}/crossmatch-sheet`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const saveTransfusionRecord = (
  id: string,
  payload: {
    transfusion_date: string;
    transfusion_start_time: string;
    transfusion_end_time: string;
    transfusing_nurse_name: string;
    nurse_signature_b64: string;
    transfusion_reaction: boolean;
    transfusion_reaction_details: string;
  }
) =>
  requestJson<TransfusionRequest>(`${SERVER_URL}/api/requests/${id}/transfusion-record`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const addCrossMatchUnit = (id: string, unit: CrossMatchUnit) =>
  requestJson<TransfusionRequest>(`${SERVER_URL}/api/requests/${id}/cross-match`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(unit),
  });

export const deleteRequest = (id: string) =>
  requestJson<{ deleted: string }>(`${SERVER_URL}/api/requests/${id}`, { method: "DELETE" });

export const clearAllRequests = () =>
  requestJson<{ cleared: boolean }>(`${SERVER_URL}/api/requests`, { method: "DELETE" });

export const fetchSettings = () => requestJson<HospitalSettings>(`${SERVER_URL}/api/settings`);

export const updateSettings = (payload: Partial<HospitalSettings>) =>
  requestJson<HospitalSettings>(`${SERVER_URL}/api/settings`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });