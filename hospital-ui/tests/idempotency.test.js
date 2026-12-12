import test from "node:test";
import assert from "node:assert/strict";
import { createIdempotencyKey, createSubmissionTracker } from "../src/core/validation/idempotency.js";

test("createIdempotencyKey produces distinct valid UUIDv4 tokens", () => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const k1 = createIdempotencyKey();
  const k2 = createIdempotencyKey();
  assert.match(k1, uuidRegex);
  assert.match(k2, uuidRegex);
  assert.notEqual(k1, k2);
});

test("submission tracker reuses key across retries and rotates only on reset", () => {
  const tracker = createSubmissionTracker();
  assert.equal(tracker.peekKey(), null);

  const attempt1 = tracker.getOrCreateKey();
  const retry1 = tracker.getOrCreateKey();
  assert.equal(retry1, attempt1);

  tracker.reset();
  assert.equal(tracker.peekKey(), null);
  const nextSubmission = tracker.getOrCreateKey();
  assert.notEqual(nextSubmission, attempt1);
});
