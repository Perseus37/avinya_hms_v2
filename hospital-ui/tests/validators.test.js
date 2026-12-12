import test from "node:test";
import assert from "node:assert/strict";
import {
  parseFastApiValidationError,
  validateAbhaNumber,
  validateDiscountReason,
  validateDobOrAge,
  validateEmail,
  validateEmarNotes,
  validatePersonName,
  validatePhone,
  validatePincode,
  validateRejectionReason,
} from "../src/core/validation/validators.js";

test("validatePersonName handles Unicode names and exact length boundaries", () => {
  assert.equal(validatePersonName("").ok, false);
  assert.equal(validatePersonName("A").ok, false);
  assert.deepEqual(validatePersonName("  आरव   शर्मा  "), {
    ok: true,
    value: "आरव शर्मा",
    error: null,
  });
  assert.equal(validatePersonName("A. K. D'Souza-Nair").ok, true);
  assert.equal(validatePersonName("John123").ok, false);
  assert.equal(validatePersonName("X".repeat(120)).ok, true);
  assert.equal(validatePersonName("X".repeat(121)).ok, false);
});

test("validatePhone normalizes Indian mobile numbers and accepts E.164", () => {
  assert.deepEqual(validatePhone("098765-43210"), {
    ok: true,
    value: "9876543210",
    error: null,
  });
  assert.equal(validatePhone("+91 98765 43210").ok, true);
  assert.equal(validatePhone("+447911123456").ok, true);
  assert.equal(validatePhone("12345").ok, false);
  assert.equal(validatePhone("5123456789").ok, false);
  assert.equal(validatePhone("", { required: false }).ok, true);
  assert.equal(validatePhone("", { required: true }).ok, false);
});

test("validatePincode and validateAbhaNumber enforce strict digit formats", () => {
  assert.deepEqual(validatePincode("560001"), { ok: true, value: "560001", error: null });
  assert.equal(validatePincode("56001").ok, false);
  assert.equal(validatePincode("56000A").ok, false);

  assert.deepEqual(validateAbhaNumber("12345678901234"), {
    ok: true,
    value: "12-3456-7890-1234",
    error: null,
  });
  assert.equal(validateAbhaNumber("12-345").ok, false);
  assert.equal(validateEmail("doc@hospital.org").ok, true);
  assert.equal(validateEmail("not-an-email").ok, false);
  assert.equal(validateEmail("a..b@hospital.org").ok, false);
});

test("validateDobOrAge distinguishes EXACT DOB vs ESTIMATED_YEAR and blocks conflicts or invalid ranges", () => {
  const ref = new Date("2026-12-12T00:00:00Z");

  assert.deepEqual(validateDobOrAge({ dobDate: "1994-05-18" }, ref), {
    ok: true,
    dobIso: "1994-05-18T00:00:00",
    dobPrecision: "EXACT",
    error: null,
  });

  assert.deepEqual(validateDobOrAge({ ageYears: "30" }, ref), {
    ok: true,
    dobIso: "1996-01-01T00:00:00",
    dobPrecision: "ESTIMATED_YEAR",
    error: null,
  });

  assert.equal(validateDobOrAge({ dobDate: "1994-05-18", ageYears: "20" }, ref).ok, false);
  assert.equal(validateDobOrAge({ dobDate: "2027-01-01" }, ref).ok, false);
  assert.equal(validateDobOrAge({ dobDate: "2023-02-29" }, ref).ok, false);
  assert.equal(validateDobOrAge({ ageYears: "126" }, ref).ok, false);
  assert.equal(validateDobOrAge({}, ref).ok, false);
});

test("clinical and billing reason validators mirror backend field bounds", () => {
  assert.equal(validateDiscountReason("OK").ok, false);
  assert.equal(validateDiscountReason("BPL").ok, true);
  assert.equal(validateDiscountReason("A".repeat(256)).ok, false);

  assert.equal(validateRejectionReason("No").ok, false);
  assert.equal(validateRejectionReason("Hemolyzed specimen").ok, true);

  assert.equal(validateEmarNotes("ADMINISTERED", "").ok, true);
  assert.equal(validateEmarNotes("HELD", "no").ok, false);
  assert.equal(validateEmarNotes("REFUSED", "Patient declined evening dose").ok, true);
});

test("parseFastApiValidationError preserves Pydantic 422 field locations cleanly", () => {
  const parsed = parseFastApiValidationError({
    detail: [
      {
        type: "string_pattern_mismatch",
        loc: ["body", "pincode"],
        msg: "String should match pattern '^[0-9]{6}$'",
      },
      {
        type: "value_error",
        loc: ["body", "email"],
        msg: "value is not a valid email address",
      },
    ],
  });

  assert.equal(parsed.fieldErrors.pincode, "String should match pattern '^[0-9]{6}$'");
  assert.equal(parsed.fieldErrors.email, "value is not a valid email address");
  assert.equal(parsed.formErrors.length, 0);

  const conflict = parseFastApiValidationError({ detail: "Duplicate ABHA number exists." });
  assert.deepEqual(conflict.formErrors, ["Duplicate ABHA number exists."]);
});
