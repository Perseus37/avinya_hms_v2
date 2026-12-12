export declare function isIntegerPaise(value: unknown): value is number;

export interface ParsePaiseResult {
  ok: boolean;
  paise: number | null;
  error: string | null;
}

export declare function parseRupeesInputToPaise(
  input: string | number,
  options?: { allowZero?: boolean; maxPaise?: number }
): ParsePaiseResult;

export declare function formatInrFromPaise(
  paise: number | null | undefined,
  options?: { alwaysShowDecimals?: boolean }
): string;

export declare function sumPaise(amounts: number[]): number;

export declare function calculateBalancePaise(
  netAmountPaise: number,
  amountPaidPaise: number
): number;
