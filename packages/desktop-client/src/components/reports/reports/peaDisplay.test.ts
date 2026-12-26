import type { PeaMonthlyHistoryPoint } from '@actual-app/core/shared/pea/history';
import type { PeaSummary } from '@actual-app/core/shared/pea/types';
import { describe, expect, it } from 'vitest';

import {
  peaAllocationRows,
  peaBreakdown,
  peaChartPoints,
  peaContributionFraction,
  peaDayChangeFraction,
  peaDayContributionFraction,
  peaEndLabelOffsets,
  peaFractionOfInvested,
  peaGlobalResult,
  peaHistorySeries,
  peaMalformedReasonCounts,
  peaRealizedFraction,
  peaRealizedResults,
  peaRealizedTotals,
  peaRecentRows,
  peaSecuritiesValue,
  peaSign,
  peaUnrealizedFraction,
  peaUnrealizedFractionOfCost,
} from './peaDisplay';

// Fictional summary: invested 10 000, one quoted position worth 6 500
// (cost 5 000), cash 5 075, dividends 75.
function makeSummary(overrides: Partial<PeaSummary> = {}): PeaSummary {
  return {
    invested: 1_000_000,
    deposits: 1_000_000,
    withdrawals: 0,
    purchases: 500_000,
    saleProceeds: 0,
    salesRealizedGain: 0,
    positionsCostBasis: 500_000,
    cash: 507_500,
    positions: [
      {
        payeeId: 'payee-a',
        quantity: 100,
        costBasis: 500_000,
        averageCost: 50,
        quote: {
          price: 65,
          previousClose: 64,
          source: 'fictional',
          timestamp: '2026-01-01T00:00:00.000Z',
        },
        value: 650_000,
        unrealizedGain: 150_000,
        dayContribution: 10_000,
        allocation: 650_000 / 1_157_500,
      },
    ],
    securityResults: [
      {
        payeeId: 'payee-a',
        realizedGain: 0,
        dividends: 7_500,
        quantity: 100,
        soldQuantity: 0,
        soldCost: 0,
        saleProceeds: 0,
      },
      {
        payeeId: 'payee-b',
        realizedGain: -20_000,
        dividends: 0,
        quantity: 0,
        soldQuantity: 10,
        soldCost: 100_000,
        saleProceeds: 80_000,
      },
      {
        payeeId: 'payee-c',
        realizedGain: 0,
        dividends: 0,
        quantity: 10,
        soldQuantity: 0,
        soldCost: 0,
        saleProceeds: 0,
      },
    ],
    realizedGain: 7_500,
    dividends: 7_500,
    unrealizedGain: 150_000,
    totalValue: 1_157_500,
    dayContribution: 10_000,
    quotesComplete: true,
    malformed: [
      {
        transactionId: 'tx-1',
        date: '2026-01-02',
        amount: -100_000,
        payeeId: 'payee-a',
        notes: '#achat',
        errors: [{ code: 'missing-quantity' }, { code: 'missing-price' }],
      },
      {
        transactionId: 'tx-2',
        date: '2026-01-03',
        amount: -100_000,
        payeeId: 'payee-a',
        notes: '#achat',
        errors: [{ code: 'missing-quantity' }],
      },
    ],
    ...overrides,
  };
}

describe('peaDisplay', () => {
  it('builds allocation rows including cash, largest first', () => {
    const rows = peaAllocationRows(makeSummary());
    expect(rows.map(row => row.payeeId)).toEqual(['payee-a', null]);
    expect(rows[0].fraction).toBeCloseTo(650_000 / 1_157_500);
    expect(rows[1].fraction).toBeCloseTo(507_500 / 1_157_500);
  });

  it('returns no allocation rows for a non-positive total', () => {
    expect(peaAllocationRows(makeSummary({ totalValue: 0 }))).toEqual([]);
  });

  it('derives securities value and global result when quotes are complete', () => {
    const summary = makeSummary();
    expect(peaSecuritiesValue(summary)).toBe(650_000);
    expect(peaGlobalResult(summary)).toBe(157_500);
    // Control equation: invested + global result = total value.
    expect(summary.invested + (peaGlobalResult(summary) ?? 0)).toBe(
      summary.totalValue,
    );
  });

  it('hides totals when quotes are incomplete', () => {
    const summary = makeSummary({ quotesComplete: false });
    expect(peaSecuritiesValue(summary)).toBeNull();
    expect(peaGlobalResult(summary)).toBeNull();
  });

  it('keeps sold or dividend-paying securities, worst total first', () => {
    expect(
      peaRealizedResults(makeSummary()).map(result => result.payeeId),
    ).toEqual(['payee-b', 'payee-a']);
  });

  it('keeps a break-even sale and totals the realized table', () => {
    const summary = makeSummary({
      securityResults: [
        {
          payeeId: 'payee-a',
          realizedGain: 0,
          dividends: 0,
          quantity: 0,
          soldQuantity: 5,
          soldCost: 50_000,
          saleProceeds: 50_000,
        },
        {
          payeeId: 'payee-b',
          realizedGain: -20_000,
          dividends: 2_500,
          quantity: 0,
          soldQuantity: 10,
          soldCost: 100_000,
          saleProceeds: 80_000,
        },
      ],
    });
    const results = peaRealizedResults(summary);
    expect(results.map(result => result.payeeId)).toEqual([
      'payee-b',
      'payee-a',
    ]);
    expect(peaRealizedTotals(results)).toEqual({
      soldCost: 150_000,
      saleProceeds: 130_000,
      realizedGain: -20_000,
      dividends: 2_500,
      total: -17_500,
    });
    expect(peaRealizedFraction(results[0])).toBeCloseTo(-0.2);
    expect(peaRealizedFraction(results[1])).toBe(0);
  });

  it('realized fraction is null without sold cost', () => {
    const dividendOnly = peaRealizedResults(makeSummary())[1];
    expect(peaRealizedFraction(dividendOnly)).toBeNull();
  });

  it('reads the breakdown, tolerating an older worker summary', () => {
    expect(peaBreakdown(makeSummary())).toEqual({
      deposits: 1_000_000,
      withdrawals: 0,
      purchases: 500_000,
      saleProceeds: 0,
      salesRealizedGain: 0,
      positionsCostBasis: 500_000,
    });
    const legacy = makeSummary();
    // Simulate a summary served by an older loot-core worker.
    const partial = { ...legacy } as Partial<typeof legacy>;
    delete partial.deposits;
    delete partial.withdrawals;
    delete partial.purchases;
    delete partial.saleProceeds;
    delete partial.salesRealizedGain;
    delete partial.positionsCostBasis;
    expect(peaBreakdown(partial as typeof legacy)).toEqual({
      deposits: null,
      withdrawals: null,
      purchases: null,
      saleProceeds: null,
      // realizedGain 7,500 - dividends 7,500
      salesRealizedGain: 0,
      // Sum of the open positions' cost basis.
      positionsCostBasis: 500_000,
    });
  });

  it('day contribution fraction uses the previous total value', () => {
    const summary = makeSummary();
    // Total 1,157,500 after a +10,000 day: previous value 1,147,500.
    expect(peaDayContributionFraction(summary)).toBeCloseTo(10_000 / 1_147_500);
    expect(peaContributionFraction(summary, 10_000)).toBeCloseTo(
      10_000 / 1_147_500,
    );
    expect(peaContributionFraction(summary, null)).toBeNull();
    expect(
      peaDayContributionFraction(makeSummary({ dayContribution: null })),
    ).toBeNull();
    expect(
      peaDayContributionFraction(makeSummary({ quotesComplete: false })),
    ).toBeNull();
  });

  it('unrealized fraction of cost uses the positions cost basis', () => {
    expect(peaUnrealizedFractionOfCost(makeSummary())).toBeCloseTo(0.3);
    expect(
      peaUnrealizedFractionOfCost(makeSummary({ quotesComplete: false })),
    ).toBeNull();
    expect(
      peaUnrealizedFractionOfCost(makeSummary({ positionsCostBasis: 0 })),
    ).toBeNull();
  });

  it('recent rows tolerate a missing field from an older worker', () => {
    expect(peaRecentRows(undefined)).toEqual([]);
    expect(peaRecentRows(null)).toEqual([]);
    const rows = [
      {
        id: 'tx-1',
        date: '2026-01-02',
        type: 'dividende' as const,
        payeeId: 'payee-a',
        quantity: null,
        price: null,
        fees: 0,
        amount: 7_500,
      },
    ];
    expect(peaRecentRows(rows)).toBe(rows);
  });

  it('groups malformed reasons by code, most frequent first', () => {
    expect(peaMalformedReasonCounts(makeSummary())).toEqual([
      { code: 'missing-quantity', count: 2 },
      { code: 'missing-price', count: 1 },
    ]);
  });

  it('classifies signs', () => {
    expect(peaSign(1)).toBe('positive');
    expect(peaSign(-1)).toBe('negative');
    expect(peaSign(0)).toBe('neutral');
  });

  it('derives day change and unrealized fractions', () => {
    const position = makeSummary().positions[0];
    // Previous close 64, price 65.
    expect(peaDayChangeFraction(position)).toBeCloseTo(1 / 64);
    expect(
      peaDayChangeFraction({
        ...position,
        quote: { ...position.quote!, dayChangePercent: 2 },
      }),
    ).toBeCloseTo(0.02);
    expect(peaDayChangeFraction({ ...position, quote: null })).toBeNull();
    expect(peaUnrealizedFraction(position)).toBeCloseTo(0.3);
    expect(
      peaUnrealizedFraction({ ...position, unrealizedGain: null }),
    ).toBeNull();
  });

  it('expresses amounts as a fraction of invested', () => {
    const summary = makeSummary();
    expect(peaFractionOfInvested(summary, 157_500)).toBeCloseTo(0.1575);
    expect(peaFractionOfInvested(makeSummary({ invested: 0 }), 100)).toBeNull();
  });

  it('values monthly history and flags months without closes', () => {
    const history: PeaMonthlyHistoryPoint[] = [
      {
        month: '2025-01',
        invested: 1_000_000,
        cash: 500_000,
        quantitiesByPayeeId: { 'payee-a': 100 },
      },
      {
        month: '2025-02',
        invested: 1_000_000,
        cash: 400_000,
        quantitiesByPayeeId: { 'payee-a': 100, 'payee-old': 10 },
      },
      {
        month: '2025-03',
        invested: 1_000_000,
        cash: 507_500,
        quantitiesByPayeeId: { 'payee-a': 100 },
      },
    ];
    const series = peaHistorySeries(history, {
      'payee-a': { '2025-01': 55, '2025-02': 60, '2025-03': 65 },
    });
    expect(series.points).toEqual([
      { month: '2025-01', invested: 1_000_000, value: 1_050_000 },
      { month: '2025-02', invested: 1_000_000, value: null },
      { month: '2025-03', invested: 1_000_000, value: 1_157_500 },
    ]);
    expect(series.missingPayeeIds).toEqual(['payee-old']);
  });

  it('history series tolerates a missing history from an older worker', () => {
    expect(peaHistorySeries(undefined, {})).toEqual({
      points: [],
      missingPayeeIds: [],
    });
    expect(peaHistorySeries(null, null)).toEqual({
      points: [],
      missingPayeeIds: [],
    });
    const series = peaHistorySeries(
      [
        {
          month: '2025-01',
          invested: 1_000_000,
          cash: 500_000,
          quantitiesByPayeeId: { 'payee-a': 100 },
        },
      ],
      undefined,
    );
    expect(series.points[0].value).toBeNull();
    expect(series.missingPayeeIds).toEqual(['payee-a']);
  });

  it('chart points drop leading unvalued months but keep one as context', () => {
    const points = [
      { month: '2022-11', invested: 100, value: null },
      { month: '2022-12', invested: 100, value: null },
      { month: '2023-01', invested: 100, value: null },
      { month: '2023-02', invested: 100, value: 110 },
      { month: '2023-03', invested: 100, value: 120 },
    ];
    expect(peaChartPoints(points).map(point => point.month)).toEqual([
      '2023-01',
      '2023-02',
      '2023-03',
    ]);
    expect(peaChartPoints(points.slice(3))).toEqual(points.slice(3));
    expect(peaChartPoints([])).toEqual([]);
  });

  it('end labels are pushed apart only when the amounts are close', () => {
    expect(peaEndLabelOffsets(100, 130)).toEqual({
      investedDy: 4,
      valueDy: 4,
    });
    expect(peaEndLabelOffsets(100, 98)).toEqual({
      investedDy: -6,
      valueDy: 14,
    });
    expect(peaEndLabelOffsets(100, 102)).toEqual({
      investedDy: 14,
      valueDy: -6,
    });
    expect(peaEndLabelOffsets(100, null)).toEqual({
      investedDy: 4,
      valueDy: 4,
    });
  });
});
