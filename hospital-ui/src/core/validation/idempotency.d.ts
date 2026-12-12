export declare function createIdempotencyKey(): string;

export interface SubmissionTracker {
  getOrCreateKey: () => string;
  peekKey: () => string | null;
  reset: () => void;
}

export declare function createSubmissionTracker(): SubmissionTracker;
