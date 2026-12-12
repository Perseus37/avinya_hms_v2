import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Authoritative identifier-only navigation context.
 *
 * Architectural boundary: ActiveCareContext stores ONLY active record IDs and
 * entry-pathway metadata so workflows preserve cross-module continuity without
 * duplicating clinical, pricing, or financial records in browser state.
 * Clinical and billing data must always be fetched and authorized from backend APIs.
 */
export type CareEntryPathway = "OPD" | "WALK_IN" | "EMERGENCY" | "DIRECT_IPD" | "DIAGNOSTICS" | "PHARMACY";

export interface CareContextIdentifiers {
  patientId: number | null;
  appointmentId: number | null;
  encounterId: number | null;
  admissionId: number | null;
  entryPathway: CareEntryPathway | null;
  linkedPriorEncounterId: number | null;
}

export interface ActiveCareContextValue extends CareContextIdentifiers {
  bindPatient: (patientId: number | null, pathway?: CareEntryPathway | null) => void;
  setCareLinks: (links: Partial<Omit<CareContextIdentifiers, "patientId">>) => void;
  clearCareContext: () => void;
}

const EMPTY_CARE_IDS: CareContextIdentifiers = {
  patientId: null,
  appointmentId: null,
  encounterId: null,
  admissionId: null,
  entryPathway: null,
  linkedPriorEncounterId: null,
};

const ActiveCareContext = createContext<ActiveCareContextValue | undefined>(undefined);

export const ActiveCareProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ids, setIds] = useState<CareContextIdentifiers>(EMPTY_CARE_IDS);

  const bindPatient = useCallback((patientId: number | null, pathway: CareEntryPathway | null = null) => {
    setIds((prev) => {
      if (patientId === null) {
        return EMPTY_CARE_IDS;
      }
      // Changing the active patient clears prior appointment/encounter/admission IDs
      // to prevent cross-patient record leakage across workspaces.
      if (prev.patientId !== patientId) {
        return {
          patientId,
          appointmentId: null,
          encounterId: null,
          admissionId: null,
          entryPathway: pathway,
          linkedPriorEncounterId: null,
        };
      }
      return {
        ...prev,
        entryPathway: pathway ?? prev.entryPathway,
      };
    });
  }, []);

  const setCareLinks = useCallback((links: Partial<Omit<CareContextIdentifiers, "patientId">>) => {
    setIds((prev) => {
      if (prev.patientId === null) {
        return prev;
      }
      return {
        ...prev,
        ...links,
      };
    });
  }, []);

  const clearCareContext = useCallback(() => {
    setIds(EMPTY_CARE_IDS);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleSessionEnd = () => {
      setIds(EMPTY_CARE_IDS);
    };
    window.addEventListener("avinya:session-expired", handleSessionEnd);
    window.addEventListener("avinya:logout", handleSessionEnd);
    return () => {
      window.removeEventListener("avinya:session-expired", handleSessionEnd);
      window.removeEventListener("avinya:logout", handleSessionEnd);
    };
  }, []);

  const value = useMemo<ActiveCareContextValue>(
    () => ({
      ...ids,
      bindPatient,
      setCareLinks,
      clearCareContext,
    }),
    [ids, bindPatient, setCareLinks, clearCareContext]
  );

  return <ActiveCareContext.Provider value={value}>{children}</ActiveCareContext.Provider>;
};

export function useActiveCare(): ActiveCareContextValue {
  const ctx = useContext(ActiveCareContext);
  if (!ctx) {
    throw new Error("useActiveCare must be used within ActiveCareProvider");
  }
  return ctx;
}
