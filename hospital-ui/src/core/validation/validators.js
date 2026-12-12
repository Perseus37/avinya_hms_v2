/**
 * Universal client-side validation & FastAPI error parsing helpers.
 * Mirrors documented field standards and verified backend schema constraints.
 * Frontend validation improves UX only; backend APIs remain authoritative.
 */

export function normalizeWhitespace(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ");
}

export function validatePersonName(rawName, options = {}) {
  const { required = true, minLength = 2, maxLength = 120 } = options;
  const normalized = normalizeWhitespace(rawName);
  if (!normalized) {
    return required
      ? { ok: false, value: "", error: "Full name is required." }
      : { ok: true, value: "", error: null };
  }
  if (normalized.length < minLength || normalized.length > maxLength) {
    return {
      ok: false,
      value: normalized,
      error: `Name must be between ${minLength} and ${maxLength} characters.`,
    };
  }
  // Allow Unicode letters, combining marks, spaces, periods, hyphens, and apostrophes.
  if (!/^[\p{L}\p{M} .'-]+$/u.test(normalized)) {
    return {
      ok: false,
      value: normalized,
      error: "Name contains unsupported special characters or numbers.",
    };
  }
  return { ok: true, value: normalized, error: null };
}

export function normalizePhone(rawPhone) {
  if (typeof rawPhone !== "string") return "";
  const stripped = rawPhone.replace(/[\s()-]+/g, "");
  if (!stripped) return "";
  // Normalize bare 10-digit Indian mobile numbers cleanly while preserving E.164 prefixes.
  if (/^[6-9]\d{9}$/.test(stripped)) {
    return stripped;
  }
  if (/^0([6-9]\d{9})$/.test(stripped)) {
    return stripped.slice(1);
  }
  return stripped;
}

export function validatePhone(rawPhone, options = {}) {
  const { required = false } = options;
  const normalized = normalizePhone(rawPhone);
  if (!normalized) {
    return required
      ? { ok: false, value: "", error: "Phone number is required." }
      : { ok: true, value: "", error: null };
  }
  const isIndianMobile = /^[6-9]\d{9}$/.test(normalized) || /^\+91[6-9]\d{9}$/.test(normalized);
  const isE164 = /^\+[1-9]\d{7,14}$/.test(normalized);
  if (!isIndianMobile && !isE164) {
    return {
      ok: false,
      value: normalized,
      error: "Enter a valid 10-digit mobile number or +country-code E.164 number.",
    };
  }
  return { ok: true, value: normalized, error: null };
}

export function validatePincode(rawPincode, options = {}) {
  const { required = false } = options;
  const trimmed = typeof rawPincode === "string" ? rawPincode.trim() : "";
  if (!trimmed) {
    return required
      ? { ok: false, value: "", error: "Pincode is required." }
      : { ok: true, value: "", error: null };
  }
  if (!/^[0-9]{6}$/.test(trimmed)) {
    return {
      ok: false,
      value: trimmed,
      error: "Pincode must be exactly 6 numeric digits.",
    };
  }
  return { ok: true, value: trimmed, error: null };
}

export function normalizeAbhaNumber(rawAbha) {
  if (typeof rawAbha !== "string") return "";
  const digits = rawAbha.replace(/[^0-9]/g, "");
  if (digits.length === 14) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}-${digits.slice(10, 14)}`;
  }
  return rawAbha.trim();
}

export function validateAbhaNumber(rawAbha, options = {}) {
  const { required = false } = options;
  const trimmed = typeof rawAbha === "string" ? rawAbha.trim() : "";
  if (!trimmed) {
    return required
      ? { ok: false, value: "", error: "ABHA number is required." }
      : { ok: true, value: "", error: null };
  }
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (digits.length !== 14) {
    return {
      ok: false,
      value: trimmed,
      error: "ABHA number must contain exactly 14 digits (XX-XXXX-XXXX-XXXX).",
    };
  }
  return { ok: true, value: normalizeAbhaNumber(digits), error: null };
}

export function validateEmail(rawEmail, options = {}) {
  const { required = false } = options;
  const trimmed = typeof rawEmail === "string" ? rawEmail.trim() : "";
  if (!trimmed) {
    return required
      ? { ok: false, value: "", error: "Email address is required." }
      : { ok: true, value: "", error: null };
  }
  if (trimmed.length > 254 || trimmed.includes("..") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return {
      ok: false,
      value: trimmed,
      error: "Enter a valid email address.",
    };
  }
  return { ok: true, value: trimmed, error: null };
}

/**
 * Validates either an exact YYYY-MM-DD date of birth or an integer age (0-125).
 * Explicitly tracks `dobPrecision` so approximate ages are never mistaken for exact birthdays.
 */
export function validateDobOrAge({ dobDate, ageYears }, referenceDate = new Date()) {
  const todayIso = referenceDate.toISOString().slice(0, 10);
  const currentYear = referenceDate.getUTCFullYear();

  const cleanDob = typeof dobDate === "string" ? dobDate.trim() : "";
  const cleanAge = ageYears === undefined || ageYears === null ? "" : String(ageYears).trim();

  if (cleanDob && cleanAge) {
    return {
      ok: false,
      dobIso: null,
      dobPrecision: null,
      error: "Provide either exact Date of Birth or estimated Age in years, not both.",
    };
  }

  if (cleanDob) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDob)) {
      return { ok: false, dobIso: null, dobPrecision: null, error: "Use YYYY-MM-DD date format." };
    }
    const parsed = new Date(`${cleanDob}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== cleanDob) {
      return { ok: false, dobIso: null, dobPrecision: null, error: "Invalid calendar date." };
    }
    if (cleanDob > todayIso) {
      return { ok: false, dobIso: null, dobPrecision: null, error: "Date of birth cannot be in the future." };
    }
    const approxAge = currentYear - parsed.getUTCFullYear();
    if (approxAge > 125) {
      return { ok: false, dobIso: null, dobPrecision: null, error: "Age exceeds 125 years limit." };
    }
    return {
      ok: true,
      dobIso: `${cleanDob}T00:00:00`,
      dobPrecision: "EXACT",
      error: null,
    };
  }

  if (!cleanAge) {
    return {
      ok: false,
      dobIso: null,
      dobPrecision: null,
      error: "Provide either Date of Birth or Age in years.",
    };
  }
  if (!/^\d+$/.test(cleanAge)) {
    return {
      ok: false,
      dobIso: null,
      dobPrecision: null,
      error: "Age in years must be a whole number.",
    };
  }
  const ageNum = Number.parseInt(cleanAge, 10);
  if (ageNum < 0 || ageNum > 125) {
    return {
      ok: false,
      dobIso: null,
      dobPrecision: null,
      error: "Age must be between 0 and 125 years.",
    };
  }
  const estimatedYear = Math.max(1900, currentYear - ageNum);
  return {
    ok: true,
    dobIso: `${estimatedYear}-01-01T00:00:00`,
    dobPrecision: "ESTIMATED_YEAR",
    error: null,
  };
}

export function validateDiscountReason(rawReason) {
  const normalized = normalizeWhitespace(rawReason);
  if (normalized.length < 3 || normalized.length > 255) {
    return {
      ok: false,
      value: normalized,
      error: "Discount/concession reason is required (3 to 255 characters).",
    };
  }
  return { ok: true, value: normalized, error: null };
}

export function validateRejectionReason(rawReason) {
  const normalized = normalizeWhitespace(rawReason);
  if (normalized.length < 3 || normalized.length > 500) {
    return {
      ok: false,
      value: normalized,
      error: "Specimen rejection reason must be 3 to 500 characters.",
    };
  }
  return { ok: true, value: normalized, error: null };
}

export function validateEmarNotes(status, rawNotes) {
  const normalized = normalizeWhitespace(rawNotes);
  const requiresJustification = status === "HELD" || status === "REFUSED" || status === "MISSED";
  if (requiresJustification && normalized.length < 3) {
    return {
      ok: false,
      value: normalized,
      error: `Clinical note (minimum 3 characters) is required when marking dose ${status}.`,
    };
  }
  if (normalized.length > 500) {
    return {
      ok: false,
      value: normalized,
      error: "Clinical note cannot exceed 500 characters.",
    };
  }
  return { ok: true, value: normalized, error: null };
}

/**
 * Parses FastAPI Pydantic HTTP 422 (`detail: [{ loc, msg, type }]`) and string
 * errors (`detail`, `message`) without discarding per-field paths.
 */
export function parseFastApiValidationError(body, fallbackMessage = "Request failed") {
  const fieldErrors = {};
  const formErrors = [];

  if (!body || typeof body !== "object") {
    return { fieldErrors, formErrors: [fallbackMessage] };
  }

  const detail = body.detail;
  if (Array.isArray(detail)) {
    for (const item of detail) {
      if (!item || typeof item !== "object") continue;
      const msg = typeof item.msg === "string" && item.msg ? item.msg : "Invalid value.";
      const loc = Array.isArray(item.loc) ? item.loc : [];
      const cleanedLoc = loc.filter((part) => part !== "body" && part !== "query" && part !== "path");
      if (cleanedLoc.length > 0) {
        const fieldKey = cleanedLoc.map(String).join(".");
        if (!fieldErrors[fieldKey]) {
          fieldErrors[fieldKey] = msg;
        }
      } else {
        formErrors.push(msg);
      }
    }
  } else if (typeof detail === "string" && detail.trim()) {
    formErrors.push(detail.trim());
  } else if (typeof body.message === "string" && body.message.trim()) {
    formErrors.push(body.message.trim());
  }

  if (formErrors.length === 0 && Object.keys(fieldErrors).length === 0) {
    formErrors.push(fallbackMessage);
  }

  return { fieldErrors, formErrors };
}
