import type { PeaSummaryResponse } from '@actual-app/core/server/pea/app';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';

import { PeaAccountHeaderValue } from './PeaAccountHeaderValue';

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  prefs: {} as Record<string, string | undefined>,
}));

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: mocks.send,
}));

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: (name: string) => [mocks.prefs[name], vi.fn()],
}));

function makeResponse(
  overrides: Partial<PeaSummaryResponse> = {},
): PeaSummaryResponse {
  return {
    configured: true,
    accountMissing: false,
    account: { id: 'account-1', name: 'PEA', offbudget: true, closed: false },
    config: {
      accountId: 'account-1',
      securities: [{ payeeId: 'payee-a', ticker: 'AAA.PA', isin: null }],
      quotesUrl: null,
    },
    configErrors: [],
    summary: {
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
          quote: null,
          value: null,
          unrealizedGain: null,
          dayContribution: null,
          allocation: null,
        },
      ],
      securityResults: [],
      realizedGain: 0,
      dividends: 0,
      unrealizedGain: 0,
      totalValue: 507_500,
      dayContribution: null,
      quotesComplete: false,
      malformed: [],
    },
    history: [],
    recentTransactions: [],
    recentDividends: [],
    ...overrides,
  };
}

function renderHeaderValue(accountId: string | undefined) {
  return render(
    <TestProviders>
      <PeaAccountHeaderValue accountId={accountId} />
    </TestProviders>,
  );
}

describe('PeaAccountHeaderValue', () => {
  afterEach(() => {
    mocks.send.mockReset();
    mocks.prefs = {};
    vi.unstubAllGlobals();
  });

  it('renders nothing and fetches nothing on a non-PEA account', () => {
    mocks.prefs = {
      'pea-account-id': 'account-1',
      'pea-securities':
        '{"version":1,"securities":[{"payeeId":"payee-a","ticker":"AAA.PA"}]}',
      'pea-quotes-url': 'https://example.com/quotes',
    };
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { container } = renderHeaderValue('account-2');

    expect(container).toBeEmptyDOMElement();
    expect(mocks.send).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows cash and the current PEA value with quotes', async () => {
    mocks.prefs = {
      'pea-account-id': 'account-1',
      'pea-securities':
        '{"version":1,"securities":[{"payeeId":"payee-a","ticker":"AAA.PA"}]}',
      'pea-quotes-url': 'https://example.com/quotes',
    };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        chart: {
          result: [
            {
              meta: {
                currency: 'EUR',
                exchangeTimezoneName: 'Europe/Paris',
                regularMarketPrice: 65,
                regularMarketTime: Date.UTC(2026, 0, 7, 16) / 1000,
              },
              timestamp: [
                Date.UTC(2026, 0, 6, 8) / 1000,
                Date.UTC(2026, 0, 7, 8) / 1000,
              ],
              indicators: { quote: [{ close: [64, 65] }] },
            },
          ],
          error: null,
        },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    mocks.send.mockImplementation(
      async (_method: string, input: { quotes?: Record<string, unknown> }) => {
        const quoted = !!input.quotes?.['payee-a'];
        const response = makeResponse();
        if (quoted && response.summary) {
          response.summary = {
            ...response.summary,
            totalValue: 1_157_500,
            quotesComplete: true,
            positions: [
              {
                ...response.summary.positions[0],
                quote: {
                  price: 65,
                  previousClose: 64,
                  source: 'Yahoo Finance',
                  timestamp: '2026-01-07T16:00:00.000Z',
                },
                value: 650_000,
              },
            ],
          };
        }
        return response;
      },
    );

    renderHeaderValue('account-1');

    expect(
      await screen.findByText(/Cash: .*5,075\.00.*PEA value: .*11,575\.00/),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/quotes/chart/AAA.PA?range=5d&interval=1d',
      expect.anything(),
    );
  });

  it('shows cash and an unavailable value without quotes', async () => {
    mocks.prefs = { 'pea-account-id': 'account-1' };
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    mocks.send.mockResolvedValue(makeResponse());

    renderHeaderValue('account-1');

    expect(
      await screen.findByText(/Cash: .*5,075\.00.*PEA value: Unavailable/),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows an unavailable value when the quotes proxy fails', async () => {
    mocks.prefs = {
      'pea-account-id': 'account-1',
      'pea-securities':
        '{"version":1,"securities":[{"payeeId":"payee-a","ticker":"AAA.PA"}]}',
      'pea-quotes-url': 'https://example.com/quotes',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );
    mocks.send.mockResolvedValue(makeResponse());

    renderHeaderValue('account-1');

    expect(
      await screen.findByText(/Cash: .*5,075\.00.*PEA value: Unavailable/),
    ).toBeInTheDocument();
  });

  it('shows both amounts unavailable when the summary cannot load', async () => {
    mocks.prefs = { 'pea-account-id': 'account-1' };
    mocks.send.mockRejectedValue(new Error('worker unavailable'));

    renderHeaderValue('account-1');

    expect(
      await screen.findByText('Cash: Unavailable · PEA value: Unavailable'),
    ).toBeInTheDocument();
  });
});
