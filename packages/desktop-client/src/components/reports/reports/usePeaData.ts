import { send } from '@actual-app/core/platform/client/connection';
import type { PeaSummaryResponse } from '@actual-app/core/server/pea/app';
import {
  parsePeaConfig,
  peaAccountIdPref,
  peaQuotesUrlPref,
  peaSecuritiesPref,
} from '@actual-app/core/shared/pea/config';
import type { PeaQuote } from '@actual-app/core/shared/pea/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { useSyncedPref } from '#hooks/useSyncedPref';

import { fetchPeaQuoteHistory, fetchPeaQuotes } from './peaQuotes';

// Shared PEA data hooks for the dashboard card and the account header
// value. Both surfaces use the same TanStack Query keys, so quotes and
// summaries fetched by one are reused by the other instead of hitting
// the quotes proxy twice. Quotes refresh every five minutes while the
// surface is visible; the previous quotes stay on screen while a
// refetch is in flight.

const QUOTES_REFETCH_INTERVAL_MS = 5 * 60 * 1000;

export function usePeaSummary(quotes?: Record<string, PeaQuote>) {
  return useQuery({
    queryKey: ['pea', 'summary', quotes ?? null],
    queryFn: async (): Promise<PeaSummaryResponse> => {
      return await send('pea-get-summary', { quotes });
    },
    placeholderData: keepPreviousData,
  });
}

export function usePeaQuotes() {
  const [accountIdPref] = useSyncedPref(peaAccountIdPref);
  const [securitiesPref] = useSyncedPref(peaSecuritiesPref);
  const [quotesUrlPref] = useSyncedPref(peaQuotesUrlPref);
  const config = parsePeaConfig({
    accountId: accountIdPref,
    securities: securitiesPref,
    quotesUrl: quotesUrlPref,
  }).config;
  const { securities, quotesUrl } = config;

  const query = useQuery({
    queryKey: [
      'pea',
      'quotes',
      quotesUrl,
      securities.map(security => `${security.payeeId}:${security.ticker}`),
    ],
    queryFn: async () => {
      if (!quotesUrl) {
        throw new Error('Quotes proxy URL is not configured');
      }
      return await fetchPeaQuotes(securities, quotesUrl);
    },
    enabled: quotesUrl != null && securities.length > 0,
    refetchInterval: QUOTES_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
    retry: false,
  });

  return { query, config };
}

export function usePeaQuoteHistory() {
  const [accountIdPref] = useSyncedPref(peaAccountIdPref);
  const [securitiesPref] = useSyncedPref(peaSecuritiesPref);
  const [quotesUrlPref] = useSyncedPref(peaQuotesUrlPref);
  const config = parsePeaConfig({
    accountId: accountIdPref,
    securities: securitiesPref,
    quotesUrl: quotesUrlPref,
  }).config;
  const { securities, quotesUrl } = config;

  return useQuery({
    queryKey: [
      'pea',
      'quote-history',
      quotesUrl,
      securities.map(security => `${security.payeeId}:${security.ticker}`),
    ],
    queryFn: async () => {
      if (!quotesUrl) {
        throw new Error('Quotes proxy URL is not configured');
      }
      return await fetchPeaQuoteHistory(securities, quotesUrl);
    },
    enabled: quotesUrl != null && securities.length > 0,
    staleTime: 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}
