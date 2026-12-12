import { httpRequest } from "../services/httpClient";
import {
  PatientQuickSearchItem,
  PatientSummaryCard,
  DoctorQueueSummary,
  DetailedBedItem,
  CashierShiftStatus,
  PatientTimelineEvent,
  RevisitEligibility,
  HardwarePrinterBackendConfig,
} from "../types";

export interface TenantBranding {
  tenant_slug: string;
  hospital_name: string;
  display_name: string;
  logo_url: string | null;
  favicon_url: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  tagline: string | null;
}

export const uiApi = {
  getTenantBranding: async (): Promise<TenantBranding> => {
    return httpRequest<TenantBranding>("/api/ui/tenant-branding");
  },
  updateTenantBranding: async (branding: Omit<TenantBranding, "tenant_slug" | "hospital_name">): Promise<TenantBranding> => {
    return httpRequest<TenantBranding>("/api/ui/tenant-branding", {
      method: "PUT",
      body: JSON.stringify(branding),
    });
  },
  uploadTenantBrandAsset: async (file: File, kind: "logo" | "favicon"): Promise<{ asset_url: string; kind: string; size_bytes: number }> => {
    const form = new FormData();
    form.append("file", file);
    return httpRequest<{ asset_url: string; kind: string; size_bytes: number }>(
      `/api/ui/tenant-branding/assets?kind=${kind}`,
      {
        method: "POST",
        body: form,
      }
    );
  },
  quickSearchPatients: async (query: string, limit = 10): Promise<PatientQuickSearchItem[]> => {
    if (!query || query.trim().length === 0) return [];
    return httpRequest<PatientQuickSearchItem[]>("/api/ui/patients/quick-search", {
      params: { q: query.trim(), limit },
    });
  },

  getPatientSummary: async (patientId: number): Promise<PatientSummaryCard> => {
    return httpRequest<PatientSummaryCard>(`/api/ui/patients/${patientId}/summary-card`);
  },

  getDoctorQueueToday: async (doctorId?: number): Promise<DoctorQueueSummary> => {
    return httpRequest<DoctorQueueSummary>("/api/ui/doctor/queue-today", {
      params: { doctor_id: doctorId },
    });
  },

  getWardBedMap: async (wardId: number): Promise<DetailedBedItem[]> => {
    return httpRequest<DetailedBedItem[]>(`/api/ui/wards/${wardId}/bed-map-detailed`);
  },

  getCashierShiftStatus: async (): Promise<CashierShiftStatus> => {
    return httpRequest<CashierShiftStatus>("/api/ui/billing/shift-status");
  },

  openCashierShift: async (counterId: string, startingFloatPaise = 0) => {
    return httpRequest("/api/ui/billing/shifts/open", {
      method: "POST",
      body: JSON.stringify({ counter_id: counterId, starting_float_paise: startingFloatPaise }),
    });
  },

  closeCashierShift: async (physicalCashCountedPaise: number, handoverNotes?: string) => {
    return httpRequest("/api/ui/billing/shifts/close", {
      method: "POST",
      body: JSON.stringify({
        physical_cash_counted_paise: physicalCashCountedPaise,
        handover_notes: handoverNotes,
      }),
    });
  },

  getOpdQueueSummary: async (queueDate?: string) => {
    return httpRequest<any>("/api/ui/opd/queue-summary", {
      params: { queue_date: queueDate },
    });
  },

  getDischargePipeline: async () => {
    return httpRequest<any[]>("/api/ui/admissions/discharge-pipeline");
  },

  getMyWorkTasks: async () => {
    return httpRequest<any[]>("/api/ui/tasks/my-work");
  },

  getPatientTimeline: async (patientId: number): Promise<PatientTimelineEvent[]> => {
    return httpRequest<PatientTimelineEvent[]>(`/api/ui/patients/${patientId}/timeline`);
  },

  getRevisitEligibility: async (patientId: number, doctorId: number): Promise<RevisitEligibility> => {
    return httpRequest<RevisitEligibility>(`/api/ui/patients/${patientId}/revisit-eligibility`, {
      params: { doctor_id: doctorId },
    });
  },

  getFacilityPrinters: async (): Promise<HardwarePrinterBackendConfig[]> => {
    return httpRequest<HardwarePrinterBackendConfig[]>("/api/ui/facility/printers");
  },

  saveFacilityPrinters: async (
    printers: HardwarePrinterBackendConfig[]
  ): Promise<HardwarePrinterBackendConfig[]> => {
    return httpRequest<HardwarePrinterBackendConfig[]>("/api/ui/facility/printers", {
      method: "POST",
      body: JSON.stringify(printers),
    });
  },
};

