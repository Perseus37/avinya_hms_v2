export interface ValidationResult<T = string> {
  ok: boolean;
  value: T;
  error: string | null;
}

export type DobPrecision = "EXACT" | "ESTIMATED_YEAR";

export interface DobValidationResult {
  ok: boolean;
  dobIso: string | null;
  dobPrecision: DobPrecision | null;
  error: string | null;
}

export interface ParsedApiErrors {
  fieldErrors: Record<string, string>;
  formErrors: string[];
}

export declare function normalizeWhitespace(value: string): string;
export declare function validatePersonName(
  rawName: string,
  options?: { required?: boolean; minLength?: number; maxLength?: number }
): ValidationResult;
export declare function normalizePhone(rawPhone: string): string;
export declare function validatePhone(
  rawPhone: string,
  options?: { required?: boolean }
): ValidationResult;
export declare function validatePincode(
  rawPincode: string,
  options?: { required?: boolean }
): ValidationResult;
export declare function normalizeAbhaNumber(rawAbha: string): string;
export declare function validateAbhaNumber(
  rawAbha: string,
  options?: { required?: boolean }
): ValidationResult;
export declare function validateEmail(
  rawEmail: string,
  options?: { required?: boolean }
): ValidationResult;
export declare function validateDobOrAge(
  input: { dobDate?: string; ageYears?: string | number | null },
  referenceDate?: Date
): DobValidationResult;
export declare function validateDiscountReason(rawReason: string): ValidationResult;
export declare function validateRejectionReason(rawReason: string): ValidationResult;
export declare function validateEmarNotes(status: string, rawNotes: string): ValidationResult;
export declare function parseFastApiValidationError(
  body: unknown,
  fallbackMessage?: string
): ParsedApiErrors;
