/**
 * Stage 0 Verified Backend Contracts & Explicit Dependency Placeholders.
 *
 * Naming convention:
 * - Contracts marked `[Implemented Backend]` match verified FastAPI routers/schemas.
 * - Contracts marked `[Proposed Backend Dependency]` represent explicit interfaces
 *   whose server endpoints are not yet implemented; frontend code must NOT simulate
 *   their success or persistence locally.
 */

// ---------------------------------------------------------------------------
// 1. Patients & MPI (`backend/domains/patients/schemas.py`) [Implemented Backend]
// ---------------------------------------------------------------------------
export type Gender = "MALE" | "FEMALE" | "OTHER";
export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";

export interface PatientCreateRequest {
  mrn?: string;
  full_name: string;
  date_of_birth: string;
  gender: Gender;
  phone_number?: string;
  abha_number?: string;
  email?: string;
  blood_group?: BloodGroup;
  address?: string;
  pincode?: string;
  city?: string;
  district?: string;
  state?: string;
  village?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  allow_network_sharing?: boolean;
}

export interface PatientResponse {
  id: number;
  mrn: string;
  full_name: string;
  date_of_birth: string;
  gender: Gender;
  phone_number?: string | null;
  abha_number?: string | null;
  email?: string | null;
  blood_group?: BloodGroup | null;
  address?: string | null;
  pincode?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  village?: string | null;
  is_active: boolean;
  allow_network_sharing: boolean;
}

// ---------------------------------------------------------------------------
// 2. OPD & ADT Encounters (`backend/domains/encounters/schemas.py`) [Implemented Backend]
// ---------------------------------------------------------------------------
export type EncounterType = "OPD" | "IPD" | "ER";
export type AdmissionType = "ROUTINE" | "EMERGENCY" | "MATERNITY" | "TRANSFER_IN";
export type AppointmentStatus =
  | "SCHEDULED"
  | "ARRIVED"
  | "IN_CONSULTATION"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";

export interface AppointmentCreateRequest {
  patient_id: number;
  doctor_id: number;
  department_id: number;
  appointment_time: string;
  reason_for_visit?: string;
}

export interface EncounterCreateRequest {
  patient_id: number;
  encounter_type: EncounterType;
  primary_doctor_id: number;
  department_id: number;
  chief_complaint_notes?: string;
}

export interface InpatientAdmissionCreateRequest {
  encounter_id: number;
  admission_type: AdmissionType;
  admitting_doctor_id: number;
  assigned_bed_id: number;
}

// ---------------------------------------------------------------------------
// 3. Clinical & Nursing eMAR (`backend/domains/clinical/schemas.py`) [Implemented Backend]
// ---------------------------------------------------------------------------
export interface ClinicalNoteCreateRequest {
  subjective_notes?: string;
  objective_notes?: string;
  assessment_notes?: string;
  plan_notes?: string;
}

export type EmarStatus = "ADMINISTERED" | "HELD" | "REFUSED" | "MISSED";

export interface EmarCreateRequest {
  prescription_item_id: number;
  status: EmarStatus;
  dose_given: string;
  scheduled_time?: string;
  notes?: string;
}

// ---------------------------------------------------------------------------
// 4. Billing (`backend/domains/billing/schemas.py`) [Implemented Backend]
// ---------------------------------------------------------------------------
export type PaymentMethod =
  | "CASH"
  | "CREDIT_CARD"
  | "INSURANCE"
  | "UPI"
  | "BANK_TRANSFER"
  | "ADVANCE_ADJUSTMENT";

export interface PaymentReceiptCreateRequest {
  amount_paid_paise: number;
  payment_method: PaymentMethod;
  transaction_reference?: string;
}

export interface InvoiceDiscountRequest {
  discount_amount_paise: number;
  discount_reason: string;
}

// ---------------------------------------------------------------------------
// 5. [Proposed Backend Dependency] Contracts (Pending Backend Approval)
// ---------------------------------------------------------------------------
export interface ProposedDuplicateCheckRequest {
  full_name: string;
  date_of_birth?: string;
  phone_number?: string;
  gender?: Gender;
}

export interface ProposedDuplicateCandidate {
  patient_id: number;
  mrn: string;
  full_name: string;
  masked_phone?: string | null;
  match_score: number;
  match_reasons: string[];
}

export type ProposedPaymentGateStatus =
  | "REQUESTED"
  | "PAYMENT_REQUIRED"
  | "PENDING_AUTHORIZATION"
  | "CONFIRMED"
  | "ACTIVATED"
  | "ACTIVATED_BY_EXCEPTION"
  | "BLOCKED";

export interface ProposedPaymentGateEvaluation {
  subject_type: "OPD_APPOINTMENT" | "DIAGNOSTIC_ORDER" | "IPD_ADMISSION" | "PHARMACY_RX";
  subject_id: number;
  gate_status: ProposedPaymentGateStatus;
  payable_paise: number;
  collection_location: string;
  explanation: string;
  policy_rule_id: string;
  allow_exception: boolean;
}
