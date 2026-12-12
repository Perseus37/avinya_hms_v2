import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import React from "react";
import { ActiveCareProvider, useActiveCare } from "../../src/contexts/ActiveCareContext";

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ActiveCareProvider>{children}</ActiveCareProvider>
);

describe("ActiveCareContext", () => {
  it("stores only record IDs and resets linked encounter/admission IDs on patient switch", () => {
    const { result } = renderHook(() => useActiveCare(), { wrapper });

    act(() => {
      result.current.bindPatient(101, "DIRECT_IPD");
      result.current.setCareLinks({ encounterId: 501, admissionId: 77 });
    });

    expect(result.current.patientId).toBe(101);
    expect(result.current.entryPathway).toBe("DIRECT_IPD");
    expect(result.current.encounterId).toBe(501);
    expect(result.current.admissionId).toBe(77);

    // Binding a new patient clears previous patient's encounter & admission links
    act(() => {
      result.current.bindPatient(202, "EMERGENCY");
    });

    expect(result.current.patientId).toBe(202);
    expect(result.current.entryPathway).toBe("EMERGENCY");
    expect(result.current.encounterId).toBeNull();
    expect(result.current.admissionId).toBeNull();
  });

  it("ignores setCareLinks when no patient is bound", () => {
    const { result } = renderHook(() => useActiveCare(), { wrapper });

    act(() => {
      result.current.setCareLinks({ encounterId: 999 });
    });

    expect(result.current.patientId).toBeNull();
    expect(result.current.encounterId).toBeNull();
  });
});
