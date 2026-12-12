import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBalancePaise,
  formatInrFromPaise,
  isIntegerPaise,
  parseRupeesInputToPaise,
  sumPaise,
} from "../src/core/money/paise.js";

test("parseRupeesInputToPaise avoids binary float rounding errors", () => {
  assert.deepEqual(parseRupeesInputToPaise("19.99"), { ok: true, paise: 1999, error: null });
  assert.deepEqual(parseRupeesInputToPaise("1,250.5"), { ok: true, paise: 125050, error: null });
  assert.deepEqual(parseRupeesInputToPaise("500"), { ok: true, paise: 50000, error: null });
});

test("parseRupeesInputToPaise validates zero, negative, decimals, and max limits", () => {
  assert.equal(parseRupeesInputToPaise("0").ok, false);
  assert.deepEqual(parseRupeesInputToPaise("0", { allowZero: true }), { ok: true, paise: 0, error: null });
  assert.equal(parseRupeesInputToPaise("-10").ok, false);
  assert.equal(parseRupeesInputToPaise("10.999").ok, false);
  assert.equal(parseRupeesInputToPaise("abc").ok, false);
  assert.equal(parseRupeesInputToPaise("100.01", { maxPaise: 10000 }).ok, false);
});

test("formatInrFromPaise rejects non-integer floats and renders valid integer paise", () => {
  assert.equal(isIntegerPaise(500.5), false);
  assert.equal(formatInrFromPaise(500.5), "--");
  assert.equal(formatInrFromPaise(null), "--");
  assert.match(formatInrFromPaise(50025), /500\.25/);
});

test("sumPaise and calculateBalancePaise enforce integer paise and compute non-negative balance", () => {
  assert.equal(sumPaise([10000, 2550, 450]), 13000);
  assert.throws(() => sumPaise([100, 12.5]), TypeError);
  assert.equal(calculateBalancePaise(15000, 5000), 10000);
  assert.equal(calculateBalancePaise(15000, 18000), 0);
});
