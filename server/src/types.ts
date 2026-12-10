export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-" | "Unknown";
export type ProductType = "Whole Blood" | "PRBC" | "Platelets" | "FFP";
export type RequestStatus = "Pending" | "Cross-Matching" | "Ready for Pickup" | "Issued" | "Transfused";

export interface RequestedProduct {
  id?: number;
  request_id?: string;
  product_type: ProductType;
  units_requested: number;
  date_required: string;
  time_required: string;
}

export interface CrossMatchUnit {
  id?: number;
  request_id?: string;
  unit_number: string;
  blood_group: string;
  blood_bag_exp: string;
  immediate_spin: "Compatible" | "Incompatible" | "N/A";
  complete_cross_match_coombs: "Compatible" | "Incompatible" | "Pending";
  match_date: string;
  cross_matched_by: string;
  technician_signature_b64: string;
}

export interface TransfusionRequest {
  id: string;
  request_code: string;
  hospital_name: string;
  is_emergency: boolean;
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
  blood_group: BloodGroup;
  prev_transfusions: boolean;
  prev_transfusions_details: string;
  prev_pregnancies: boolean;
  prev_pregnancies_details: string;
  reason_for_transfusion: string;
  requesting_doctor_name: string;
  doctor_signature_b64: string;
  lab_technician_name: string;
  lab_technician_signature_b64: string;
  lab_confirmed_at: string;

  // ZMHL/IMH/F 5.4-018 Crossmatch Sheet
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

  // FRM-INF-MED-01 Page 1 & Page 2 (Issue + Nurse Bedside Transfusion Record)
  date_of_issue: string;
  transfusion_date: string;
  transfusion_start_time: string;
  transfusion_end_time: string;
  transfusing_nurse_name: string;
  nurse_signature_b64: string;
  transfusion_reaction: boolean;
  transfusion_reaction_details: string;

  ai_recommended_summary: string;
  created_at: string;
  products: RequestedProduct[];
  cross_match_units: CrossMatchUnit[];
}