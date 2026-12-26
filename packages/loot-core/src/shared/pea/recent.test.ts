import { peaFixtureTransactions } from './fixtures';
import { computePeaRecentTransactions } from './recent';
import type { PeaTransactionInput } from './types';

function transaction(
  overrides: Partial<PeaTransactionInput>,
): PeaTransactionInput {
  return {
    id: 'tx',
    date: '2025-01-01',
    amount: 0,
    payeeId: null,
    notes: null,
    ...overrides,
  };
}

describe('computePeaRecentTransactions', () => {
  it('returns the fixture operations newest first, parsed', () => {
    const recent = computePeaRecentTransactions(peaFixtureTransactions);
    expect(recent.transactions.map(entry => entry.id)).toEqual([
      'fixture-withdrawal',
      'fixture-sell-share',
      'fixture-dividend-share',
      'fixture-buy-share',
      'fixture-sell-etf',
      'fixture-dividend-etf',
      'fixture-buy-etf-2',
      'fixture-buy-etf-1',
      'fixture-deposit',
    ]);
    expect(recent.transactions[1]).toEqual({
      id: 'fixture-sell-share',
      date: '2025-07-01',
      type: 'vente',
      payeeId: 'action-exemple',
      quantity: 10,
      price: 90,
      fees: 2,
      amount: 89800,
    });
    expect(recent.transactions[8]).toEqual({
      id: 'fixture-deposit',
      date: '2025-01-02',
      type: 'versement',
      payeeId: null,
      quantity: null,
      price: null,
      fees: 0,
      amount: 1000000,
    });
    expect(recent.dividends.map(entry => entry.id)).toEqual([
      'fixture-dividend-share',
      'fixture-dividend-etf',
    ]);
  });

  it('caps both lists at the limit', () => {
    const transactions: PeaTransactionInput[] = [
      transaction({ id: 'deposit', amount: 1000000, notes: '#versement' }),
    ];
    for (let index = 0; index < 15; index++) {
      transactions.push(
        transaction({
          id: `dividend-${index}`,
          date: `2025-02-${String(index + 1).padStart(2, '0')}`,
          amount: 1000,
          payeeId: 'a',
          notes: '#dividende',
        }),
      );
    }
    const recent = computePeaRecentTransactions(transactions);
    expect(recent.transactions).toHaveLength(12);
    expect(recent.transactions[0].id).toBe('dividend-14');
    expect(recent.dividends).toHaveLength(12);
    expect(recent.dividends[0].id).toBe('dividend-14');
    expect(
      computePeaRecentTransactions(transactions, 3).transactions,
    ).toHaveLength(3);
  });

  it('excludes malformed, payee-less and oversell transactions', () => {
    const recent = computePeaRecentTransactions([
      transaction({ id: 'deposit', amount: 100000, notes: '#versement' }),
      transaction({
        id: 'buy',
        date: '2025-01-02',
        amount: -100000,
        payeeId: 'a',
        notes: '#achat #qte:10 #cours:100',
      }),
      transaction({
        id: 'no-tags',
        date: '2025-01-03',
        amount: -50000,
        payeeId: 'a',
        notes: 'achat libre',
      }),
      transaction({
        id: 'no-payee',
        date: '2025-01-04',
        amount: -50000,
        notes: '#achat #qte:5 #cours:100',
      }),
      transaction({
        id: 'oversell',
        date: '2025-01-05',
        amount: 165000,
        payeeId: 'a',
        notes: '#vente #qte:15 #cours:110',
      }),
      transaction({
        id: 'sell',
        date: '2025-01-06',
        amount: 110000,
        payeeId: 'a',
        notes: '#vente #qte:10 #cours:110',
      }),
    ]);
    expect(recent.transactions.map(entry => entry.id)).toEqual([
      'sell',
      'buy',
      'deposit',
    ]);
    expect(recent.dividends).toEqual([]);
  });

  it('keeps same-day input order, reversed for display', () => {
    const recent = computePeaRecentTransactions([
      transaction({
        id: 'buy',
        amount: -100000,
        payeeId: 'a',
        notes: '#achat #qte:10 #cours:100',
      }),
      transaction({
        id: 'sell',
        amount: 110000,
        payeeId: 'a',
        notes: '#vente #qte:10 #cours:110',
      }),
    ]);
    expect(recent.transactions.map(entry => entry.id)).toEqual(['sell', 'buy']);
  });

  it('empty input gives empty lists', () => {
    expect(computePeaRecentTransactions([])).toEqual({
      transactions: [],
      dividends: [],
    });
  });
});
