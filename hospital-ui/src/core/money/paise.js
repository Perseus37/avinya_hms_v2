/**
 * Strict integer-paise financial helpers.
 * Never perform floating-point INR arithmetic in application state.
 */

export function isIntegerPaise(value) {
  return typeof value === "number" && Number.isInteger(value) && Number.isSafeInteger(value);
}

/**
 * Parses a human INR string/number (max 2 decimals) into exact integer paise
 * without float multiplication rounding errors (e.g. "19.99" -> 1999).
 */
export function parseRupeesInputToPaise(input, options = {}) {
  const { allowZero = false, maxPaise = 1000000000 } = options;
  const raw = typeof input === "number" ? String(input) : typeof input === "string" ? input.trim() : "";
  if (!raw) {
    return { ok: false, paise: null, error: "Amount is required." };
  }
  const normalized = raw.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return {
      ok: false,
      paise: null,
      error: "Enter a valid non-negative amount with up to 2 decimal places.",
    };
  }
  const [wholePart, fracPart = ""] = normalized.split(".");
  const paise = Number(wholePart) * 100 + Number(fracPart.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise)) {
    return { ok: false, paise: null, error: "Amount exceeds supported numeric range." };
  }
  if (!allowZero && paise === 0) {
    return { ok: false, paise: null, error: "Amount must be greater than zero." };
  }
  if (paise > maxPaise) {
    return { ok: false, paise: null, error: "Amount exceeds configured maximum limit." };
  }
  return { ok: true, paise, error: null };
}

export function formatInrFromPaise(paise, options = {}) {
  if (!isIntegerPaise(paise)) return "--";
  const { alwaysShowDecimals = true } = options;
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: alwaysShowDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function sumPaise(amounts) {
  let total = 0;
  for (const item of amounts || []) {
    if (!isIntegerPaise(item)) {
      throw new TypeError(`Expected integer paise value, received ${String(item)}`);
    }
    total += item;
  }
  return total;
}

export function calculateBalancePaise(netAmountPaise, amountPaidPaise) {
  if (!isIntegerPaise(netAmountPaise) || !isIntegerPaise(amountPaidPaise)) {
    throw new TypeError("Invoice amounts must be integer paise.");
  }
  return Math.max(0, netAmountPaise - amountPaidPaise);
}
