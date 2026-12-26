import { describe, expect, it } from 'vitest';

import { peaFixtureTransactions } from './fixtures';
import { computePeaMonthlyHistory } from './history';
import type { PeaTransactionInput } from './types';

describe('computePeaMonthlyHistory', () => {
  it('reconstructs month-end invested, cash and quantities', () => {
    const history = computePeaMonthlyHistory(peaFixtureTransactions);
    expect(history.map(point => point.month)).toEqual([
      '2025-01',
      '2025-02',
      '2025-03',
      '2025-04',
      '2025-05',
      '2025-06',
      '2025-07',
      '2025-08',
    ]);
    // January: deposit 10,000, buy 100 ETF for 5,000.
    expect(history[0]).toEqual({
      month: '2025-01',
      invested: 1_000_000,
      cash: 500_000,
      quantitiesByPayeeId: { 'etf-exemple': 100 },
    });
    // April: dividend and partial sale applied, 120 ETF left.
    expect(history[3].cash).toBe(500_000 - 301_000 + 7_500 + 209_500);
    expect(history[3].quantitiesByPayeeId).toEqual({ 'etf-exemple': 120 });
    // May: the share position appears next to the ETF.
    expect(history[4].quantitiesByPayeeId).toEqual({
      'etf-exemple': 120,
      'action-exemple': 10,
    });
    // August: share fully sold in July, withdrawal applied; the final
    // point matches the summary fixture.
    expect(history[7]).toEqual({
      month: '2025-08',
      invested: 950_000,
      cash: 357_600,
      quantitiesByPayeeId: { 'etf-exemple': 120 },
    });
  });

  it('carries the state over months without operations', () => {
    const transactions: PeaTransactionInput[] = [
      {
        id: 'a',
        date: '2025-01-15',
        amount: 100_000,
        payeeId: null,
        notes: '#versement',
      },
      {
        id: 'b',
        date: '2025-04-15',
        amount: -50_000,
        payeeId: 'payee-a',
        notes: '#achat #qte:10 #cours:50.00',
      },
    ];
    const history = computePeaMonthlyHistory(transactions);
    expect(history.map(point => point.month)).toEqual([
      '2025-01',
      '2025-02',
      '2025-03',
      '2025-04',
    ]);
    expect(history[1]).toEqual({
      month: '2025-02',
      invested: 100_000,
      cash: 100_000,
      quantitiesByPayeeId: {},
    });
    expect(history[3].quantitiesByPayeeId).toEqual({ 'payee-a': 10 });
  });

  it('excludes malformed transactions and oversells', () => {
    const transactions: PeaTransactionInput[] = [
      {
        id: 'a',
        date: '2025-01-10',
        amount: 100_000,
        payeeId: null,
        notes: '#versement',
      },
      {
        id: 'b',
        date: '2025-01-11',
        amount: -50_000,
        payeeId: 'payee-a',
        notes: '#achat',
      },
      {
        id: 'c',
        date: '2025-02-10',
        amount: 60_000,
        payeeId: 'payee-a',
        notes: '#vente #qte:10 #cours:60.00',
      },
    ];
    expect(computePeaMonthlyHistory(transactions)).toEqual([
      {
        month: '2025-01',
        invested: 100_000,
        cash: 100_000,
        quantitiesByPayeeId: {},
      },
    ]);
  });

  it('returns no point without valid operations', () => {
    expect(computePeaMonthlyHistory([])).toEqual([]);
  });
});
