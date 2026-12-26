import { parsePeaTags } from './parse-tags';
import type { PeaTransactionInput } from './types';

// Monthly reconstruction of the PEA state from its transactions, for
// the value-versus-invested chart. Pure, no I/O: the caller values
// each month with historical closes fetched from the quotes proxy.
//
// One point per calendar month, from the first valid operation to the
// last one, months without operations included (state carried over).
// Each point is the state at month end: invested (deposits minus
// withdrawals), cash (real historical cash, sum of the signed valid
// amounts) and the quantity held per payee, fully sold securities
// included while they were held. Malformed transactions are excluded
// exactly like in computePeaSummary; they are reported there, not
// here.

export type PeaMonthlyHistoryPoint = {
  // Calendar month, YYYY-MM.
  month: string;
  // Deposits minus withdrawals at month end, in cents.
  invested: number;
  // Cash balance at month end, in cents.
  cash: number;
  // Quantity held per payee at month end; zero quantities omitted.
  quantitiesByPayeeId: Record<string, number>;
};

const QUANTITY_EPSILON = 1e-9;

function monthOf(date: string): string {
  return date.slice(0, 7);
}

function nextMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  if (monthNumber === 12) {
    return `${year + 1}-01`;
  }
  return `${year}-${String(monthNumber + 1).padStart(2, '0')}`;
}

export function computePeaMonthlyHistory(
  transactions: PeaTransactionInput[],
): PeaMonthlyHistoryPoint[] {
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
  let invested = 0;
  let cash = 0;
  let currentMonth: string | null = null;
  const points: PeaMonthlyHistoryPoint[] = [];

  function snapshot(month: string): PeaMonthlyHistoryPoint {
    const quantitiesByPayeeId: Record<string, number> = {};
    for (const [payeeId, quantity] of quantities) {
      if (quantity > QUANTITY_EPSILON) {
        quantitiesByPayeeId[payeeId] = quantity;
      }
    }
    return { month, invested, cash, quantitiesByPayeeId };
  }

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
    if (operation.type === 'vente') {
      const held = quantities.get(payeeId ?? '') ?? 0;
      if (operation.quantity > held + QUANTITY_EPSILON) {
        // Oversell: excluded, like in computePeaSummary.
        continue;
      }
    }

    const month = monthOf(transaction.date);
    if (currentMonth === null) {
      currentMonth = month;
    }
    while (currentMonth < month) {
      points.push(snapshot(currentMonth));
      currentMonth = nextMonth(currentMonth);
    }

    switch (operation.type) {
      case 'versement':
      case 'retrait': {
        invested += transaction.amount;
        cash += transaction.amount;
        break;
      }
      case 'achat': {
        quantities.set(
          payeeId ?? '',
          (quantities.get(payeeId ?? '') ?? 0) + operation.quantity,
        );
        cash += transaction.amount;
        break;
      }
      case 'vente': {
        const remaining =
          (quantities.get(payeeId ?? '') ?? 0) - operation.quantity;
        quantities.set(
          payeeId ?? '',
          remaining <= QUANTITY_EPSILON ? 0 : remaining,
        );
        cash += transaction.amount;
        break;
      }
      case 'dividende': {
        cash += transaction.amount;
        break;
      }
      default: {
        break;
      }
    }
  }

  if (currentMonth !== null) {
    points.push(snapshot(currentMonth));
  }
  return points;
}
