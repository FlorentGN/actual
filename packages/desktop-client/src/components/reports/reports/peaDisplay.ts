import type { PeaMonthlyHistoryPoint } from '@actual-app/core/shared/pea/history';
import type {
  PeaParseErrorCode,
  PeaPosition,
  PeaRecentTransaction,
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

// Per-security realized results worth listing in the realized-sales
// table: any security that was sold (even at exactly break-even) or
// paid dividends, fully sold or still held. Sorted by total result
// (sales + dividends), worst first, like the Grist dashboard. The
// sold figures are read tolerantly: an older loot-core worker may
// serve a summary without them.
export function peaRealizedResults(summary: PeaSummary): PeaSecurityResult[] {
  return summary.securityResults
    .filter(
      result =>
        (result.soldQuantity ?? 0) > 0 ||
        result.realizedGain !== 0 ||
        result.dividends !== 0,
    )
    .sort(
      (a, b) => a.realizedGain + a.dividends - (b.realizedGain + b.dividends),
    );
}

export type PeaRealizedTotals = {
  soldCost: number;
  saleProceeds: number;
  realizedGain: number;
  dividends: number;
  total: number;
};

// Column totals of the realized-sales table. Quantities are not
// summed: shares of different securities do not add up.
export function peaRealizedTotals(
  results: PeaSecurityResult[],
): PeaRealizedTotals {
  const totals: PeaRealizedTotals = {
    soldCost: 0,
    saleProceeds: 0,
    realizedGain: 0,
    dividends: 0,
    total: 0,
  };
  for (const result of results) {
    totals.soldCost += result.soldCost ?? 0;
    totals.saleProceeds += result.saleProceeds ?? 0;
    totals.realizedGain += result.realizedGain;
    totals.dividends += result.dividends;
    totals.total += result.realizedGain + result.dividends;
  }
  return totals;
}

// Realized gain as a fraction of the cost of the sold shares. Null
// when nothing was sold (dividends-only row) or when an older worker
// did not provide the sold cost.
export function peaRealizedFraction(result: PeaSecurityResult): number | null {
  const soldCost = result.soldCost ?? 0;
  if (soldCost <= 0) {
    return null;
  }
  return result.realizedGain / soldCost;
}

export type PeaBreakdown = {
  // Null when an older loot-core worker served a summary without the
  // breakdown fields; the card then shows the cash formula without
  // numbers instead of inventing them.
  deposits: number | null;
  withdrawals: number | null;
  purchases: number | null;
  saleProceeds: number | null;
  salesRealizedGain: number;
  positionsCostBasis: number;
};

export function peaBreakdown(summary: PeaSummary): PeaBreakdown {
  const numberOrNull = (value: number | undefined) =>
    typeof value === 'number' ? value : null;
  return {
    deposits: numberOrNull(summary.deposits),
    withdrawals: numberOrNull(summary.withdrawals),
    purchases: numberOrNull(summary.purchases),
    saleProceeds: numberOrNull(summary.saleProceeds),
    salesRealizedGain:
      numberOrNull(summary.salesRealizedGain) ??
      summary.realizedGain - summary.dividends,
    positionsCostBasis:
      numberOrNull(summary.positionsCostBasis) ??
      summary.positions.reduce((sum, position) => sum + position.costBasis, 0),
  };
}

// Day contribution as a fraction of the previous total value (total
// value minus the day contribution), so the per-position
// contributions in points add up to it. Null without quotes or
// without day data.
export function peaDayContributionFraction(summary: PeaSummary): number | null {
  if (!summary.quotesComplete || summary.dayContribution == null) {
    return null;
  }
  const previousValue = summary.totalValue - summary.dayContribution;
  if (previousValue <= 0) {
    return null;
  }
  return summary.dayContribution / previousValue;
}

// One position's day contribution in points of the previous total
// value, as a fraction. Null under the same conditions as
// peaDayContributionFraction, or without a contribution.
export function peaContributionFraction(
  summary: PeaSummary,
  dayContribution: number | null,
): number | null {
  if (
    !summary.quotesComplete ||
    summary.dayContribution == null ||
    dayContribution == null
  ) {
    return null;
  }
  const previousValue = summary.totalValue - summary.dayContribution;
  if (previousValue <= 0) {
    return null;
  }
  return dayContribution / previousValue;
}

// Unrealized gain as a fraction of the remaining cost of the open
// positions. Null without complete quotes or without cost.
export function peaUnrealizedFractionOfCost(
  summary: PeaSummary,
): number | null {
  if (!summary.quotesComplete) {
    return null;
  }
  const costBasis = peaBreakdown(summary).positionsCostBasis;
  if (costBasis <= 0) {
    return null;
  }
  return summary.unrealizedGain / costBasis;
}

// Recent operations as served by the handler, read tolerantly: an
// older loot-core worker may not send the field at all.
export function peaRecentRows(
  rows: PeaRecentTransaction[] | null | undefined,
): PeaRecentTransaction[] {
  return rows ?? [];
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
  // Tolerated as null/undefined: an older loot-core worker may serve
  // a summary response without the history field, and the card must
  // render without the chart instead of crashing.
  history: PeaMonthlyHistoryPoint[] | null | undefined,
  closesByPayeeId: Record<string, Record<string, number>> | null | undefined,
): PeaHistorySeries {
  const missing = new Set<string>();
  const points = (history ?? []).map(point => {
    let value = point.cash;
    let complete = true;
    for (const [payeeId, quantity] of Object.entries(
      point.quantitiesByPayeeId,
    )) {
      const close = closesByPayeeId?.[payeeId]?.[point.month];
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

// Points actually drawn: leading months without a value (securities
// held then are not mapped, so no close) only stretch the time axis
// and crush the valued period against the right edge. Keep one such
// month as context, drop the rest. The invested line is still exact
// over the drawn window.
export function peaChartPoints(
  points: PeaHistorySeriesPoint[],
): PeaHistorySeriesPoint[] {
  const firstValued = points.findIndex(point => point.value != null);
  if (firstValued <= 1) {
    return points;
  }
  return points.slice(firstValued - 1);
}

// Vertical offsets for the two end-of-curve labels. When the final
// value sits close to the invested amount, the labels would overlap
// and be crossed by both lines, so they are pushed apart, the higher
// amount up and the lower one down.
export function peaEndLabelOffsets(
  invested: number,
  value: number | null,
): { investedDy: number; valueDy: number } {
  if (value == null || invested <= 0) {
    return { investedDy: 4, valueDy: 4 };
  }
  if (Math.abs(value - invested) / invested >= 0.04) {
    return { investedDy: 4, valueDy: 4 };
  }
  return value >= invested
    ? { investedDy: 14, valueDy: -6 }
    : { investedDy: -6, valueDy: 14 };
}
