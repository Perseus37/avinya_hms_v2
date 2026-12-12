import { httpRequest } from "../services/httpClient";

export const registersApi = {
  getMidnightCensus: async (dateStr?: string) => {
    return httpRequest("/api/registers/midnight-census", {
      params: { census_date: dateStr },
    });
  },

  getCashierReconciliation: async (startDate?: string, endDate?: string) => {
    return httpRequest("/api/registers/cashier-shift-reconciliation", {
      params: { start_date: startDate, end_date: endDate },
    });
  },

  getNdpsLedger: async (startDate?: string, endDate?: string) => {
    return httpRequest("/api/registers/ndps-ledger", {
      params: { start_date: startDate, end_date: endDate },
    });
  },

  getArAging: async (asOfDate?: string) => {
    return httpRequest("/api/registers/ar-aging", {
      params: { as_of_date: asOfDate },
    });
  },

  getBiomedicalWaste: async (startDate?: string, endDate?: string) => {
    return httpRequest("/api/registers/biomedical-waste", {
      params: { start_date: startDate, end_date: endDate },
    });
  },

  getDataInventory: async () => {
    return httpRequest<{
      tenant_id: number;
      total_hospital_records: number;
      timestamp_utc: string;
      tables: Record<string, number>;
    }>("/api/analytics/data-inventory");
  },
};

