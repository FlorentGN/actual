import { describe, expect, it } from 'vitest';

import {
  isConfiguredPeaAccount,
  peaAccountHeaderAmounts,
} from './peaAccountHeaderValue';

function makeResponse(summary: Record<string, unknown>) {
  return {
    configured: true,
    accountMissing: false,
    account: { id: 'account-1', name: 'PEA', offbudget: true, closed: false },
    summary,
  };
}

describe('isConfiguredPeaAccount', () => {
  it('matches only the configured account', () => {
    expect(isConfiguredPeaAccount('account-1', 'account-1')).toBe(true);
    expect(isConfiguredPeaAccount('account-1', ' account-1 ')).toBe(true);
    expect(isConfiguredPeaAccount('account-2', 'account-1')).toBe(false);
    expect(isConfiguredPeaAccount(undefined, 'account-1')).toBe(false);
    expect(isConfiguredPeaAccount('account-1', undefined)).toBe(false);
    expect(isConfiguredPeaAccount('account-1', '')).toBe(false);
  });
});

describe('peaAccountHeaderAmounts', () => {
  it('reports cash and total value with complete quotes', () => {
    const data = makeResponse({
      cash: 507_500,
      totalValue: 1_157_500,
      quotesComplete: true,
      positions: [{ payeeId: 'payee-a', value: 650_000 }],
    });
    expect(peaAccountHeaderAmounts(data, 'account-1')).toEqual({
      cash: 507_500,
      totalValue: 1_157_500,
    });
  });

  it('keeps cash but hides the value without complete quotes', () => {
    const data = makeResponse({
      cash: 507_500,
      // Cash-only total served when a position has no quote; it must
      // never be presented as the PEA value.
      totalValue: 507_500,
      quotesComplete: false,
      positions: [{ payeeId: 'payee-a', value: null }],
    });
    expect(peaAccountHeaderAmounts(data, 'account-1')).toEqual({
      cash: 507_500,
      totalValue: null,
    });
  });

  it('tolerates an older worker without the quotesComplete field', () => {
    const quoted = makeResponse({
      cash: 507_500,
      totalValue: 1_157_500,
      positions: [{ payeeId: 'payee-a', value: 650_000 }],
    });
    expect(peaAccountHeaderAmounts(quoted, 'account-1')).toEqual({
      cash: 507_500,
      totalValue: 1_157_500,
    });

    const unquoted = makeResponse({
      cash: 507_500,
      totalValue: 507_500,
      positions: [{ payeeId: 'payee-a', value: null }],
    });
    expect(peaAccountHeaderAmounts(unquoted, 'account-1')).toEqual({
      cash: 507_500,
      totalValue: null,
    });
  });

  it('reports both amounts unavailable on missing or malformed fields', () => {
    expect(peaAccountHeaderAmounts(undefined, 'account-1')).toEqual({
      cash: null,
      totalValue: null,
    });
    expect(peaAccountHeaderAmounts(null, 'account-1')).toEqual({
      cash: null,
      totalValue: null,
    });
    expect(
      peaAccountHeaderAmounts({ configured: false, summary: null }, 'a'),
    ).toEqual({ cash: null, totalValue: null });
    expect(
      peaAccountHeaderAmounts(
        makeResponse({ cash: '507500', totalValue: Number.NaN }),
        'account-1',
      ),
    ).toEqual({ cash: null, totalValue: null });
  });

  it('never reports amounts for another account or a missing account', () => {
    const data = makeResponse({
      cash: 507_500,
      totalValue: 1_157_500,
      quotesComplete: true,
      positions: [],
    });
    expect(peaAccountHeaderAmounts(data, 'account-2')).toEqual({
      cash: null,
      totalValue: null,
    });
    expect(
      peaAccountHeaderAmounts(
        { ...data, accountMissing: true, summary: null },
        'account-1',
      ),
    ).toEqual({ cash: null, totalValue: null });
  });
});
