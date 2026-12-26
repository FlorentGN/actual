import { parsePeaTags } from './parse-tags';
import type { PeaRecentTransaction, PeaTransactionInput } from './types';

// Recent valid operations for the PEA card, newest first. Pure, no
// I/O. Malformed transactions are excluded exactly like in
// computePeaSummary (unparseable tags, missing payee, oversell);
// they are reported there, not here.

export const peaRecentTransactionsLimit = 12;

const QUANTITY_EPSILON = 1e-9;

export type PeaRecentTransactions = {
  // Most recent valid operations of every type, newest first.
  transactions: PeaRecentTransaction[];
  // Most recent dividends, newest first.
  dividends: PeaRecentTransaction[];
};

export function computePeaRecentTransactions(
  transactions: PeaTransactionInput[],
  limit: number = peaRecentTransactionsLimit,
): PeaRecentTransactions {
  // Chronological, stable for same-day operations, so the oversell
  // check sees the same order as computePeaSummary.
  const sorted = transactions
    .map((transaction, index) => ({ transaction, index }))
    .sort((a, b) => {
      if (a.transaction.date !== b.transaction.date) {
        return a.transaction.date < b.transaction.date ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map(entry => entry.transaction);

  const quantities = new Map<string, number>();
  const valid: PeaRecentTransaction[] = [];

  for (const transaction of sorted) {
    const parsed = parsePeaTags(transaction.notes, transaction.amount);
    if (!parsed.ok) {
      continue;
    }
    const operation = parsed.operation;
    const payeeId = transaction.payeeId;
    if (
      operation.type !== 'versement' &&
      operation.type !== 'retrait' &&
      !payeeId
    ) {
      continue;
    }
    if (operation.type === 'achat') {
      quantities.set(
        payeeId ?? '',
        (quantities.get(payeeId ?? '') ?? 0) + operation.quantity,
      );
    }
    if (operation.type === 'vente') {
      const held = quantities.get(payeeId ?? '') ?? 0;
      if (operation.quantity > held + QUANTITY_EPSILON) {
        continue;
      }
      const remaining = held - operation.quantity;
      quantities.set(
        payeeId ?? '',
        remaining <= QUANTITY_EPSILON ? 0 : remaining,
      );
    }
    valid.push({
      id: transaction.id,
      date: transaction.date,
      type: operation.type,
      payeeId,
      quantity: operation.quantity,
      price: operation.price,
      fees: operation.fees,
      amount: transaction.amount,
    });
  }

  const newestFirst = [...valid].reverse();
  return {
    transactions: newestFirst.slice(0, limit),
    dividends: newestFirst
      .filter(entry => entry.type === 'dividende')
      .slice(0, limit),
  };
}
