import type { PeaMonthlyHistoryPoint } from '@actual-app/core/shared/pea/history';
import type {
  PeaParseErrorCode,
  PeaPosition,
  PeaSecurityResult,
  PeaSummary,
} from '@actual-app/core/shared/pea/types';

// Pure display derivations for the PEA card, kept out of the component
// so they can be unit tested without rendering. Amounts stay in cents
// (full precision) until the component formats them.

export type PeaAllocationRow = {
  // Payee id of the position, or null for the cash row.
  payeeId: string | null;
  // Value in cents.
  value: number;
  // Share of the total PEA value, as a fraction.
  fraction: number;
};

// Allocation rows for quoted positions plus cash, largest first. Rows
// are only meaningful when every position has a quote; callers check
// summary.quotesComplete before showing them as a full allocation.
export function peaAllocationRows(summary: PeaSummary): PeaAllocationRow[] {
  if (summary.totalValue <= 0) {
    return [];
  }
  const rows: PeaAllocationRow[] = [];
  for (const position of summary.positions) {
    if (position.value != null) {
      rows.push({
        payeeId: position.payeeId,
        value: position.value,
        fraction: position.value / summary.totalValue,
      });
    }
  }
  rows.push({
    payeeId: null,
    value: summary.cash,
    fraction: summary.cash / summary.totalValue,
  });
  return rows.sort((a, b) => b.value - a.value);
}

// Securities value in cents, or null when some position has no quote:
// a partial total must never be presented as the PEA value.
export function peaSecuritiesValue(summary: PeaSummary): number | null {
  if (!summary.quotesComplete) {
    return null;
  }
  return summary.totalValue - summary.cash;
}

// Global result (realized + unrealized) in cents, or null when quotes
// are incomplete. With it, the control equation invested + global
// result = total value can be displayed.
export function peaGlobalResult(summary: PeaSummary): number | null {
  if (!summary.quotesComplete) {
    return null;
  }
  return summary.realizedGain + summary.unrealizedGain;
}

// Per-security realized results worth listing: any security with a
// realized gain/loss or dividends, fully sold or still held.
export function peaRealizedResults(summary: PeaSummary): PeaSecurityResult[] {
  return summary.securityResults.filter(
    result => result.realizedGain !== 0 || result.dividends !== 0,
  );
}

// Malformed transactions grouped by error code, most frequent first.
export function peaMalformedReasonCounts(
  summary: PeaSummary,
): Array<{ code: PeaParseErrorCode; count: number }> {
  const counts = new Map<PeaParseErrorCode, number>();
  for (const malformed of summary.malformed) {
    for (const error of malformed.errors) {
      counts.set(error.code, (counts.get(error.code) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count);
}

export type PeaSign = 'positive' | 'negative' | 'neutral';

export function peaSign(value: number): PeaSign {
  if (value > 0) {
    return 'positive';
  }
  if (value < 0) {
    return 'negative';
  }
  return 'neutral';
}

// Day change as a fraction, from the same sources as the day
// contribution: the source percent first, else the explicit previous
// close. Null when neither is available, guardrail included.
export function peaDayChangeFraction(position: PeaPosition): number | null {
  const quote = position.quote;
  if (!quote) {
    return null;
  }
  if (quote.dayChangePercent != null) {
    return quote.dayChangePercent / 100;
  }
  if (quote.previousClose != null && quote.previousClose > 0) {
    return (quote.price - quote.previousClose) / quote.previousClose;
  }
  return null;
}

// Unrealized gain as a fraction of the remaining cost basis.
export function peaUnrealizedFraction(position: PeaPosition): number | null {
  if (position.unrealizedGain == null || position.costBasis <= 0) {
    return null;
  }
  return position.unrealizedGain / position.costBasis;
}

// Amount as a fraction of the invested amount, for the percentages
// shown under the headline figures. Null when nothing is invested.
export function peaFractionOfInvested(
  summary: PeaSummary,
  amountCents: number,
): number | null {
  if (summary.invested <= 0) {
    return null;
  }
  return amountCents / summary.invested;
}

export type PeaHistorySeriesPoint = {
  month: string;
  // Invested at month end, in cents.
  invested: number;
  // Securities at monthly closes plus cash, in cents; null when a
  // security held that month has no mapped ticker or no close.
  value: number | null;
};

export type PeaHistorySeries = {
  points: PeaHistorySeriesPoint[];
  // Payees held in some month without a monthly close, so those
  // months have no value. Mapping sold securities too fills them.
  missingPayeeIds: string[];
};

// Values the monthly history with monthly closes keyed by payee id.
// A month is only valued when every security held that month has a
// close for that exact month; nothing is carried over or invented.
export function peaHistorySeries(
  // Undefined when the budget worker still serves a handler from
  // before the history field existed (stale cache after an update):
  // the chart is simply skipped instead of crashing the card.
  history: PeaMonthlyHistoryPoint[] | null | undefined,
  closesByPayeeId: Record<string, Record<string, number>>,
): PeaHistorySeries {
  const missing = new Set<string>();
  const points = (history ?? []).map(point => {
    let value = point.cash;
    let complete = true;
    for (const [payeeId, quantity] of Object.entries(
      point.quantitiesByPayeeId,
    )) {
      const close = closesByPayeeId[payeeId]?.[point.month];
      if (close == null) {
        complete = false;
        missing.add(payeeId);
      } else {
        value += quantity * close * 100;
      }
    }
    return {
      month: point.month,
      invested: point.invested,
      value: complete ? value : null,
    };
  });
  return { points, missingPayeeIds: [...missing] };
}
