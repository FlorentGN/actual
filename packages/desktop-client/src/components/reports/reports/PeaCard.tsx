import React, { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Block } from '@actual-app/components/block';
import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type { PeaSummaryResponse } from '@actual-app/core/server/pea/app';
import {
  parsePeaConfig,
  peaAccountIdPref,
  peaQuotesUrlPref,
  peaSecuritiesPref,
} from '@actual-app/core/shared/pea/config';
import type { PeaConfigErrorCode } from '@actual-app/core/shared/pea/config';
import type {
  PeaOperationType,
  PeaParseErrorCode,
  PeaQuote,
  PeaRecentTransaction,
  PeaSummary,
} from '@actual-app/core/shared/pea/types';
import type { PeaWidget } from '@actual-app/core/types/models';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import {
  CartesianGrid,
  Tooltip as ChartTooltip,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import type { LabelProps } from 'recharts';

import { AnimatedRefresh } from '#components/AnimatedRefresh';
import { FinancialText } from '#components/FinancialText';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { ReportCard } from '#components/reports/ReportCard';
import { ReportCardName } from '#components/reports/ReportCardName';
import { useFormat } from '#hooks/useFormat';
import { usePayeesById } from '#hooks/usePayees';
import { useSyncedPref } from '#hooks/useSyncedPref';

import {
  peaAllocationRows,
  peaBreakdown,
  peaContributionFraction,
  peaDayChangeFraction,
  peaDayContributionFraction,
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
import type { PeaSign } from './peaDisplay';
import { fetchPeaQuoteHistory, fetchPeaQuotes } from './peaQuotes';
import type { PeaQuoteFailure, PeaQuoteFailureReason } from './peaQuotes';

// PEA tracking card (fork). One widget showing the whole PEA summary,
// mirroring the Grist "Suivi du PEA" dashboard in the Actual style:
// header with quote source and refresh, hero valuation, KPI cards,
// global view with its two breakdown tables, allocation, positions
// table, value-versus-invested chart, recent movements and
// dividends, realized sales table and a limits card.
//
// Quotes come from the user-configured quotes proxy (see peaQuotes.ts):
// only tickers are sent, failures flag the affected line, and totals
// that need quotes are shown as unavailable rather than valued at
// average cost. Quotes refresh on open, from the header button and
// every five minutes while the dashboard is visible; the previous
// quotes stay on screen while a refetch is in flight.
//
// The response is read tolerantly: an older loot-core worker may
// serve a summary without the history, recent-transactions or
// breakdown fields, and the card must still render.

const QUOTES_REFETCH_INTERVAL_MS = 5 * 60 * 1000;
const DASH = '—';
const BULLET = '•';

const allocationColors = [
  theme.chartQual1,
  theme.chartQual2,
  theme.chartQual3,
  theme.chartQual4,
  theme.chartQual5,
  theme.chartQual6,
  theme.chartQual7,
  theme.chartQual8,
  theme.chartQual9,
];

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

type PeaCardProps = {
  widgetId: string;
  isEditing?: boolean;
  meta?: PeaWidget['meta'];
  onMetaChange: (newMeta: PeaWidget['meta']) => void;
};

export function PeaCard({
  widgetId,
  isEditing,
  meta = {},
  onMetaChange,
}: PeaCardProps) {
  const { t, i18n } = useTranslation();
  const [nameMenuOpen, setNameMenuOpen] = useState(false);
  const { query: quotesQuery, config } = usePeaQuotes();
  const historyQuery = usePeaQuoteHistory();
  const summaryQuery = usePeaSummary(quotesQuery.data?.quotesByPayeeId);
  const { data: payeesById = {} } = usePayeesById();

  const quotesEnabled =
    config.quotesUrl != null && config.securities.length > 0;
  const isRefreshing = quotesQuery.isFetching || summaryQuery.isFetching;
  const refresh = () => {
    if (quotesEnabled) {
      void quotesQuery.refetch();
    }
    void summaryQuery.refetch();
  };

  const payeeName = (payeeId: string) =>
    payeesById[payeeId]?.name ?? t('Unknown payee');

  const latestQuoteTimestamp =
    summaryQuery.data?.summary?.positions.reduce<string | null>(
      (latest, position) =>
        position.quote && (latest == null || position.quote.timestamp > latest)
          ? position.quote.timestamp
          : latest,
      null,
    ) ?? null;

  return (
    <ReportCard
      widgetId={widgetId}
      isEditing={isEditing}
      disableClick={nameMenuOpen}
      onRename={() => setNameMenuOpen(true)}
    >
      <View
        style={{
          flex: 1,
          padding: 20,
          overflowY: 'auto',
          height: '100%',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <View style={{ gap: 2, minWidth: 0 }}>
            <ReportCardName
              name={meta?.name || t('PEA tracking')}
              isEditing={nameMenuOpen}
              onChange={newName => {
                onMetaChange({ ...meta, name: newName });
                setNameMenuOpen(false);
              }}
              onClose={() => setNameMenuOpen(false)}
            />
            {latestQuoteTimestamp && (
              <Block
                style={{
                  fontSize: 12,
                  color: theme.pageTextSubdued,
                  lineHeight: 1.4,
                }}
              >
                {t(
                  'Quotes: Yahoo Finance via the quotes proxy, possibly delayed · {{time}}',
                  {
                    time: new Intl.DateTimeFormat(i18n.language, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(latestQuoteTimestamp)),
                  },
                )}
              </Block>
            )}
          </View>
          <Button
            variant="normal"
            aria-label={t('Refresh quotes')}
            isDisabled={isRefreshing}
            onPress={refresh}
            style={{ flexShrink: 0 }}
          >
            <AnimatedRefresh
              animating={isRefreshing}
              iconStyle={{ color: theme.pageTextSubdued }}
            />
            <Block style={{ marginLeft: 6 }}>
              <Trans>Refresh</Trans>
            </Block>
          </Button>
        </View>
        {summaryQuery.isPending ? (
          <LoadingIndicator />
        ) : summaryQuery.isError ? (
          <Block style={{ color: theme.errorText, marginTop: 10 }}>
            <Trans>The PEA summary could not be loaded.</Trans>
          </Block>
        ) : (
          <PeaCardContent
            data={summaryQuery.data}
            payeeName={payeeName}
            quoteFailures={quotesQuery.data?.failures ?? []}
            closesByPayeeId={historyQuery.data?.closesByPayeeId ?? {}}
          />
        )}
      </View>
    </ReportCard>
  );
}

function PeaCardContent({
  data,
  payeeName,
  quoteFailures,
  closesByPayeeId,
}: {
  data: PeaSummaryResponse;
  payeeName: (payeeId: string) => string;
  quoteFailures: PeaQuoteFailure[];
  closesByPayeeId: Record<string, Record<string, number>>;
}) {
  const { t } = useTranslation();

  return (
    <View style={{ gap: 16, marginTop: 14 }}>
      {data.configErrors.length > 0 && (
        <View style={{ gap: 2, flexShrink: 0 }}>
          <Block style={{ color: theme.warningText, fontWeight: 600 }}>
            <Trans>PEA configuration problems</Trans>
          </Block>
          {data.configErrors.map((error, index) => (
            <Block
              key={`${error.code}-${index}`}
              style={{ color: theme.warningText, fontSize: 12 }}
            >
              {configErrorLabel(error.code, t)}
              {error.detail ? ` (${error.detail})` : ''}
            </Block>
          ))}
        </View>
      )}

      {!data.configured ? (
        <Block style={{ color: theme.pageTextSubdued }}>
          <Trans>
            No PEA account is configured yet. Choose the PEA account and map its
            payees to tickers in the settings to see the summary here.
          </Trans>
        </Block>
      ) : data.accountMissing || !data.summary ? (
        <Block style={{ color: theme.pageTextSubdued }}>
          {data.account?.closed
            ? t('The configured PEA account ({{name}}) is closed.', {
                name: data.account.name,
              })
            : t(
                'The configured PEA account no longer exists. Choose another account in the settings.',
              )}
        </Block>
      ) : (
        <PeaSummaryContent
          data={data}
          summary={data.summary}
          payeeName={payeeName}
          quoteFailures={quoteFailures}
          closesByPayeeId={closesByPayeeId}
        />
      )}
    </View>
  );
}

type PeaFormatters = {
  money: (cents: number | null, signed?: boolean) => string;
  percent: (fraction: number | null) => string;
  signedPercent: (fraction: number | null) => string | null;
  points: (fraction: number | null) => string | null;
  decimal: (value: number, maximumFractionDigits?: number) => string;
  date: (isoDate: string) => string;
  dateTime: (isoTimestamp: string) => string;
};

function PeaSummaryContent({
  data,
  summary,
  payeeName,
  quoteFailures,
  closesByPayeeId,
}: {
  data: PeaSummaryResponse;
  summary: PeaSummary;
  payeeName: (payeeId: string) => string;
  quoteFailures: PeaQuoteFailure[];
  closesByPayeeId: Record<string, Record<string, number>>;
}) {
  const { t, i18n } = useTranslation();
  const format = useFormat();

  const breakdown = peaBreakdown(summary);
  const globalResult = peaGlobalResult(summary);
  const securitiesValue = peaSecuritiesValue(summary);
  const allocationRows = peaAllocationRows(summary);
  const realizedResults = peaRealizedResults(summary);
  const realizedTotals = peaRealizedTotals(realizedResults);
  const malformedReasons = peaMalformedReasonCounts(summary);
  const failureByPayeeId = new Map(
    quoteFailures.map(failure => [failure.payeeId, failure]),
  );
  const mappedPayeeIds = new Set(
    data.config.securities.map(security => security.payeeId),
  );
  const securityByPayeeId = new Map(
    data.config.securities.map(security => [security.payeeId, security]),
  );
  // Guarded on both sides: peaHistorySeries tolerates a missing
  // history, and the caller never passes an undefined field through.
  const historySeries = peaHistorySeries(data.history ?? [], closesByPayeeId);
  const recentTransactions = peaRecentRows(data.recentTransactions);
  const recentDividends = peaRecentRows(data.recentDividends);
  const latestQuoteTimestamp = summary.positions.reduce<string | null>(
    (latest, position) =>
      position.quote && (latest == null || position.quote.timestamp > latest)
        ? position.quote.timestamp
        : latest,
    null,
  );
  const allQuotesFailed =
    quoteFailures.length > 0 &&
    summary.positions.length > 0 &&
    summary.positions.every(position => position.quote == null);
  const dayFraction = peaDayContributionFraction(summary);
  const sortedPositions = [...summary.positions].sort((a, b) => {
    if (a.value == null && b.value == null) {
      return 0;
    }
    if (a.value == null) {
      return 1;
    }
    if (b.value == null) {
      return -1;
    }
    return b.value - a.value;
  });

  const formatters: PeaFormatters = {
    money: (cents, signed = false) =>
      cents == null
        ? t('Unavailable')
        : format(
            Math.round(cents),
            signed ? 'financial-with-sign' : 'financial',
          ),
    percent: fraction =>
      fraction == null
        ? t('Unavailable')
        : new Intl.NumberFormat(i18n.language, {
            style: 'percent',
            maximumFractionDigits: 1,
          }).format(fraction),
    signedPercent: fraction =>
      fraction == null
        ? null
        : new Intl.NumberFormat(i18n.language, {
            style: 'percent',
            maximumFractionDigits: 1,
            signDisplay: 'exceptZero',
          }).format(fraction),
    points: fraction =>
      fraction == null
        ? null
        : new Intl.NumberFormat(i18n.language, {
            style: 'percent',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
            signDisplay: 'exceptZero',
          }).format(fraction),
    decimal: (value, maximumFractionDigits = 4) =>
      new Intl.NumberFormat(i18n.language, {
        maximumFractionDigits,
      }).format(value),
    date: isoDate =>
      new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }).format(new Date(`${isoDate}T00:00:00.000Z`)),
    dateTime: isoTimestamp =>
      new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(isoTimestamp)),
  };
  const { money, percent, signedPercent } = formatters;

  const cashFormula =
    breakdown.deposits != null &&
    breakdown.withdrawals != null &&
    breakdown.purchases != null &&
    breakdown.saleProceeds != null
      ? t(
          'Calculated cash = deposits {{deposits}} - withdrawals {{withdrawals}} - purchases {{purchases}} + sales {{sales}} + dividends {{dividends}}',
          {
            deposits: money(breakdown.deposits),
            withdrawals: money(breakdown.withdrawals),
            purchases: money(breakdown.purchases),
            sales: money(breakdown.saleProceeds),
            dividends: money(summary.dividends),
          },
        )
      : t(
          'Calculated cash = deposits - withdrawals - purchases + sales + dividends',
        );

  return (
    <View style={{ gap: 16 }}>
      {quoteFailures.length > 0 && (
        <Block
          style={{ color: theme.warningText, fontSize: 12, flexShrink: 0 }}
        >
          {allQuotesFailed
            ? t(
                'Quotes could not be fetched ({{tickers}}). The summary is shown without valuation.',
                {
                  tickers: quoteFailures
                    .map(failure => failure.ticker)
                    .join(', '),
                },
              )
            : t('Quotes could not be fetched for {{tickers}}.', {
                tickers: quoteFailures
                  .map(failure => failure.ticker)
                  .join(', '),
              })}
        </Block>
      )}
      {data.config.quotesUrl == null && data.config.securities.length > 0 && (
        <Block
          style={{
            color: theme.pageTextSubdued,
            fontSize: 12,
            flexShrink: 0,
          }}
        >
          <Trans>
            Set the quotes proxy URL in the settings to fetch quotes.
          </Trans>
        </Block>
      )}
      {data.config.quotesUrl != null && data.config.securities.length === 0 && (
        <Block
          style={{
            color: theme.pageTextSubdued,
            fontSize: 12,
            flexShrink: 0,
          }}
        >
          <Trans>Map payees to tickers in the settings to fetch quotes.</Trans>
        </Block>
      )}

      <SectionCard>
        <Block style={sectionTitleStyle}>
          <Trans>Total valuation (securities + cash)</Trans>
        </Block>
        <FinancialText
          style={{
            fontSize: 36,
            fontWeight: 700,
            lineHeight: 1.15,
            color: theme.pageText,
          }}
        >
          {summary.quotesComplete
            ? money(summary.totalValue)
            : t('Unavailable')}
        </FinancialText>
        {summary.dayContribution != null && summary.quotesComplete ? (
          <Block
            style={{
              fontSize: 14,
              fontWeight: 600,
              lineHeight: 1.4,
              color: signColor(peaSign(summary.dayContribution)),
            }}
          >
            {t('Day contribution {{amount}} ({{percent}})', {
              amount: money(summary.dayContribution, true),
              percent: signedPercent(dayFraction) ?? DASH,
            })}
          </Block>
        ) : (
          <Block
            style={{
              fontSize: 13,
              lineHeight: 1.4,
              color: theme.pageTextSubdued,
            }}
          >
            <Trans>Day contribution unavailable</Trans>
          </Block>
        )}
        <Block
          style={{
            fontSize: 13,
            lineHeight: 1.45,
            color: theme.pageTextSubdued,
          }}
        >
          {summary.quotesComplete
            ? t('Securities {{securities}} · Cash {{cash}}', {
                securities: money(securitiesValue),
                cash: money(summary.cash),
              })
            : t('Cash {{cash}}', { cash: money(summary.cash) })}
        </Block>
        <Block
          style={{
            fontSize: 12,
            lineHeight: 1.45,
            color: theme.pageTextSubdued,
          }}
        >
          {cashFormula}
        </Block>
      </SectionCard>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 12,
          flexShrink: 0,
        }}
      >
        <KpiCard
          label={t('Total invested')}
          value={money(summary.invested)}
          detail={
            breakdown.deposits != null && breakdown.withdrawals != null
              ? t('Deposits {{deposits}} · Withdrawals {{withdrawals}}', {
                  deposits: money(breakdown.deposits),
                  withdrawals: money(breakdown.withdrawals),
                })
              : t('Deposits minus withdrawals')
          }
        />
        <KpiCard
          label={t('Current value')}
          value={
            summary.quotesComplete
              ? money(summary.totalValue)
              : t('Unavailable')
          }
          detail={
            summary.quotesComplete
              ? t('Securities {{securities}} · Cash {{cash}}', {
                  securities: money(securitiesValue),
                  cash: money(summary.cash),
                })
              : t('Unavailable without quotes')
          }
          sign={
            summary.quotesComplete && globalResult != null
              ? peaSign(globalResult)
              : undefined
          }
        />
        <KpiCard
          label={t('Collected (sales + dividends)')}
          value={money(summary.realizedGain, true)}
          detail={t('Sales {{sales}} · Dividends {{dividends}}', {
            sales: money(breakdown.salesRealizedGain, true),
            dividends: money(summary.dividends),
          })}
          sign={peaSign(summary.realizedGain)}
        />
        <KpiCard
          label={t('Unrealized gain/loss')}
          value={
            summary.quotesComplete
              ? money(summary.unrealizedGain, true)
              : t('Unavailable')
          }
          detail={
            summary.quotesComplete
              ? t('{{percent}} of the remaining cost {{cost}}', {
                  percent:
                    signedPercent(peaUnrealizedFractionOfCost(summary)) ?? DASH,
                  cost: money(breakdown.positionsCostBasis),
                })
              : t('Unavailable without quotes')
          }
          sign={
            summary.quotesComplete ? peaSign(summary.unrealizedGain) : undefined
          }
        />
      </View>

      <SectionCard title={t('Overview')}>
        <FinancialText
          style={{
            fontSize: 15,
            fontWeight: 600,
            lineHeight: 1.45,
            color: theme.pageText,
          }}
        >
          {globalResult == null
            ? t(
                'Invested {{invested}} + collected {{collected}} + unrealized unavailable = value unavailable without quotes',
                {
                  invested: money(summary.invested),
                  collected: money(summary.realizedGain, true),
                },
              )
            : t(
                'Invested {{invested}} + collected {{collected}} + unrealized {{unrealized}} = value {{value}}',
                {
                  invested: money(summary.invested),
                  collected: money(summary.realizedGain, true),
                  unrealized: money(summary.unrealizedGain, true),
                  value: money(summary.totalValue),
                },
              )}
        </FinancialText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
          <MiniTable
            caption={t('Result breakdown')}
            rows={[
              { label: t('Total invested'), value: money(summary.invested) },
              {
                label: t('Collected (sales + dividends)'),
                value: money(summary.realizedGain, true),
                sign: peaSign(summary.realizedGain),
              },
              {
                label: t('Unrealized gain/loss'),
                value: summary.quotesComplete
                  ? money(summary.unrealizedGain, true)
                  : t('Unavailable'),
                sign: summary.quotesComplete
                  ? peaSign(summary.unrealizedGain)
                  : undefined,
              },
            ]}
            total={{
              label: t('Current value'),
              value: summary.quotesComplete
                ? money(summary.totalValue)
                : t('Unavailable'),
            }}
          />
          <MiniTable
            caption={t('Value reconstruction')}
            rows={[
              {
                label: t('Cost of open positions'),
                value: money(breakdown.positionsCostBasis),
              },
              {
                label: t('Unrealized gain/loss'),
                value: summary.quotesComplete
                  ? money(summary.unrealizedGain, true)
                  : t('Unavailable'),
                sign: summary.quotesComplete
                  ? peaSign(summary.unrealizedGain)
                  : undefined,
              },
              {
                label: t('Securities'),
                value: summary.quotesComplete
                  ? money(securitiesValue)
                  : t('Unavailable'),
                bold: true,
              },
              { label: t('Cash'), value: money(summary.cash) },
            ]}
            total={{
              label: t('Current value'),
              value: summary.quotesComplete
                ? money(summary.totalValue)
                : t('Unavailable'),
            }}
          />
        </View>
      </SectionCard>

      <SectionCard title={t('Allocation')}>
        {!summary.quotesComplete || allocationRows.length === 0 ? (
          <Block style={{ color: theme.pageTextSubdued, lineHeight: 1.45 }}>
            <Trans>Unavailable without quotes</Trans>
          </Block>
        ) : (
          allocationRows.map((row, index) => {
            const security = row.payeeId
              ? securityByPayeeId.get(row.payeeId)
              : undefined;
            const color =
              row.payeeId == null
                ? theme.pageTextSubdued
                : allocationColors[index % allocationColors.length];
            return (
              <View key={row.payeeId ?? 'cash'} style={{ gap: 4 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 10,
                  }}
                >
                  <Block
                    style={{
                      color: theme.pageText,
                      lineHeight: 1.4,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {row.payeeId
                      ? security?.ticker
                        ? `${payeeName(row.payeeId)} (${security.ticker})`
                        : payeeName(row.payeeId)
                      : t('Cash')}
                  </Block>
                  <FinancialText
                    style={{ color: theme.pageText, whiteSpace: 'nowrap' }}
                  >
                    {`${money(row.value)} · ${percent(row.fraction)}`}
                  </FinancialText>
                </View>
                <View
                  style={{
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: theme.menuBackground,
                  }}
                >
                  <View
                    style={{
                      height: '100%',
                      borderRadius: 4,
                      backgroundColor: color,
                      width: `${Math.max(0, Math.min(100, row.fraction * 100))}%`,
                    }}
                  />
                </View>
              </View>
            );
          })
        )}
      </SectionCard>

      <SectionCard title={t('Open positions')}>
        {summary.positions.length === 0 ? (
          <Block style={{ color: theme.pageTextSubdued }}>
            <Trans>No open position.</Trans>
          </Block>
        ) : (
          <ScrollTable
            minWidth={900}
            columns={[
              { label: t('Security'), align: 'left' },
              { label: t('Quantity') },
              { label: t('Average cost') },
              { label: t('Quote') },
              { label: t('Value') },
              { label: t('Weight') },
              { label: t('Day') },
              { label: t('Contribution') },
              { label: t('Unrealized gain/loss') },
            ]}
          >
            <tbody>
              {sortedPositions.map(position => {
                const security = securityByPayeeId.get(position.payeeId);
                const dayChange = peaDayChangeFraction(position);
                const unrealizedFraction = peaUnrealizedFraction(position);
                const contributionPoints = peaContributionFraction(
                  summary,
                  position.dayContribution,
                );
                const identity = (
                  <View style={{ gap: 0, minWidth: 0 }}>
                    <Block
                      style={{
                        fontWeight: 600,
                        color: theme.pageText,
                        lineHeight: 1.35,
                      }}
                    >
                      {payeeName(position.payeeId)}
                    </Block>
                    {(security?.isin || security?.ticker) && (
                      <Block style={cellSubStyle}>
                        {[security?.isin, security?.ticker]
                          .filter(Boolean)
                          .join(' · ')}
                      </Block>
                    )}
                  </View>
                );
                return (
                  <tr key={position.payeeId} style={rowStyle}>
                    <td style={{ ...cellStyle, textAlign: 'left' }}>
                      {position.quote ? (
                        <Tooltip
                          content={t(
                            'Quote {{quote}} ({{source}}) · {{time}}',
                            {
                              quote: formatters.decimal(
                                position.quote.price,
                                2,
                              ),
                              source: position.quote.source,
                              time: formatters.dateTime(
                                position.quote.timestamp,
                              ),
                            },
                          )}
                        >
                          {identity}
                        </Tooltip>
                      ) : (
                        identity
                      )}
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>
                        {formatters.decimal(position.quantity)}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>
                        {formatters.decimal(position.averageCost, 2)}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      {position.quote ? (
                        <FinancialText>
                          {formatters.decimal(position.quote.price, 2)}
                        </FinancialText>
                      ) : (
                        <Block
                          style={{
                            fontSize: 12,
                            color: theme.warningText,
                            lineHeight: 1.4,
                          }}
                        >
                          {quoteUnavailableLabel(
                            failureByPayeeId.get(position.payeeId),
                            mappedPayeeIds.has(position.payeeId),
                            t,
                          )}
                        </Block>
                      )}
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>
                        {position.value == null
                          ? t('Unavailable')
                          : money(position.value)}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>
                        {position.allocation == null
                          ? DASH
                          : percent(position.allocation)}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      <FinancialText
                        style={{
                          color:
                            dayChange == null
                              ? theme.pageTextSubdued
                              : signColor(peaSign(dayChange)),
                        }}
                      >
                        {signedPercent(dayChange) ?? DASH}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      {position.dayContribution == null ? (
                        <FinancialText style={{ color: theme.pageTextSubdued }}>
                          {DASH}
                        </FinancialText>
                      ) : (
                        <View style={{ alignItems: 'flex-end', gap: 0 }}>
                          <FinancialText
                            style={{
                              color: signColor(
                                peaSign(position.dayContribution),
                              ),
                            }}
                          >
                            {money(position.dayContribution, true)}
                          </FinancialText>
                          {contributionPoints != null && (
                            <Block style={cellSubStyle}>
                              {t('{{points}} pts', {
                                points:
                                  formatters.points(contributionPoints) ?? DASH,
                              })}
                            </Block>
                          )}
                        </View>
                      )}
                    </td>
                    <td style={cellStyle}>
                      {position.unrealizedGain == null ? (
                        <FinancialText style={{ color: theme.pageTextSubdued }}>
                          <Trans>Unavailable</Trans>
                        </FinancialText>
                      ) : (
                        <View style={{ alignItems: 'flex-end', gap: 0 }}>
                          <FinancialText
                            style={{
                              color: signColor(
                                peaSign(position.unrealizedGain),
                              ),
                            }}
                          >
                            {money(position.unrealizedGain, true)}
                          </FinancialText>
                          {unrealizedFraction != null && (
                            <Block style={cellSubStyle}>
                              {signedPercent(unrealizedFraction)}
                            </Block>
                          )}
                        </View>
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr style={rowStyle}>
                <th
                  scope="row"
                  style={{ ...cellStyle, textAlign: 'left', fontWeight: 600 }}
                >
                  <Trans>Cash</Trans>
                </th>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>
                  <FinancialText>{money(summary.cash)}</FinancialText>
                </td>
                <td style={cellStyle}>
                  <FinancialText>
                    {summary.quotesComplete && summary.totalValue > 0
                      ? percent(summary.cash / summary.totalValue)
                      : DASH}
                  </FinancialText>
                </td>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>{DASH}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr style={totalRowStyle}>
                <th
                  scope="row"
                  style={{ ...cellStyle, textAlign: 'left', fontWeight: 600 }}
                >
                  <Trans>Total (securities + cash)</Trans>
                </th>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>
                  <FinancialText style={{ fontWeight: 600 }}>
                    {summary.quotesComplete
                      ? money(summary.totalValue)
                      : t('Unavailable')}
                  </FinancialText>
                </td>
                <td style={cellStyle}>
                  <FinancialText style={{ fontWeight: 600 }}>
                    {summary.quotesComplete ? percent(1) : DASH}
                  </FinancialText>
                </td>
                <td style={cellStyle}>
                  <FinancialText
                    style={{
                      fontWeight: 600,
                      color:
                        dayFraction == null
                          ? theme.pageTextSubdued
                          : signColor(peaSign(dayFraction)),
                    }}
                  >
                    {signedPercent(dayFraction) ?? DASH}
                  </FinancialText>
                </td>
                <td style={cellStyle}>
                  {summary.dayContribution == null ||
                  !summary.quotesComplete ? (
                    DASH
                  ) : (
                    <View style={{ alignItems: 'flex-end', gap: 0 }}>
                      <FinancialText
                        style={{
                          fontWeight: 600,
                          color: signColor(peaSign(summary.dayContribution)),
                        }}
                      >
                        {money(summary.dayContribution, true)}
                      </FinancialText>
                      {dayFraction != null && (
                        <Block style={cellSubStyle}>
                          {t('{{points}} pts', {
                            points: formatters.points(dayFraction) ?? DASH,
                          })}
                        </Block>
                      )}
                    </View>
                  )}
                </td>
                <td style={cellStyle}>
                  {summary.quotesComplete ? (
                    <View style={{ alignItems: 'flex-end', gap: 0 }}>
                      <FinancialText
                        style={{
                          fontWeight: 600,
                          color: signColor(peaSign(summary.unrealizedGain)),
                        }}
                      >
                        {money(summary.unrealizedGain, true)}
                      </FinancialText>
                      <Block style={cellSubStyle}>
                        {signedPercent(peaUnrealizedFractionOfCost(summary)) ??
                          DASH}
                      </Block>
                    </View>
                  ) : (
                    t('Unavailable')
                  )}
                </td>
              </tr>
            </tfoot>
          </ScrollTable>
        )}
      </SectionCard>

      <SectionCard title={t('Value vs invested')}>
        {historySeries.points.length > 1 ? (
          <>
            <PeaHistoryChart
              points={historySeries.points}
              currentValue={summary.quotesComplete ? summary.totalValue : null}
              currentMonth={latestQuoteTimestamp?.slice(0, 7) ?? null}
              investedLabel={t('Total invested')}
              valueLabel={t('Current value')}
              formatMoney={cents => money(cents)}
              language={i18n.language}
            />
            {historySeries.missingPayeeIds.length > 0 && (
              <Block
                style={{
                  fontSize: 12,
                  color: theme.pageTextSubdued,
                  lineHeight: 1.45,
                }}
              >
                {t(
                  'Months holding {{names}} have no value: map those payees to tickers in the settings to complete the chart.',
                  {
                    names: historySeries.missingPayeeIds
                      .map(payeeId => payeeName(payeeId))
                      .join(', '),
                  },
                )}
              </Block>
            )}
          </>
        ) : (
          <Block style={{ color: theme.pageTextSubdued, lineHeight: 1.45 }}>
            <Trans>Not enough history to draw the chart yet.</Trans>
          </Block>
        )}
        <Block
          style={{
            fontSize: 12,
            color: theme.pageTextSubdued,
            lineHeight: 1.5,
          }}
        >
          <Trans>
            Monthly reconstruction: each month is valued with the monthly closes
            of the securities held that month, plus the real cash balance at
            month end. A month holding a security without a monthly close has no
            value and is left blank, never carried over or estimated. The
            invested line is deposits minus withdrawals. The current month uses
            the latest quotes when they are complete.
          </Trans>
        </Block>
      </SectionCard>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 16,
          flexShrink: 0,
        }}
      >
        <SectionCard
          title={t('Recent movements')}
          style={{ flex: '1 1 340px', minWidth: 0 }}
        >
          {recentTransactions.length === 0 ? (
            <Block style={{ color: theme.pageTextSubdued }}>
              <Trans>No movement yet.</Trans>
            </Block>
          ) : (
            recentTransactions.map(entry => (
              <MovementRow
                key={entry.id}
                entry={entry}
                payeeName={payeeName}
                formatters={formatters}
              />
            ))
          )}
        </SectionCard>
        <SectionCard
          title={t('Dividends received')}
          style={{ flex: '1 1 340px', minWidth: 0 }}
        >
          {recentDividends.length === 0 ? (
            <Block style={{ color: theme.pageTextSubdued }}>
              <Trans>No dividend yet.</Trans>
            </Block>
          ) : (
            recentDividends.map(entry => (
              <MovementRow
                key={entry.id}
                entry={entry}
                payeeName={payeeName}
                formatters={formatters}
              />
            ))
          )}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              gap: 10,
              paddingTop: 8,
              borderTop: `1px solid ${theme.tableBorder}`,
            }}
          >
            <Block style={{ fontWeight: 600, color: theme.pageText }}>
              <Trans>Total dividends received (all time)</Trans>
            </Block>
            <FinancialText
              style={{
                fontWeight: 600,
                color: signColor(peaSign(summary.dividends)),
              }}
            >
              {money(summary.dividends)}
            </FinancialText>
          </View>
        </SectionCard>
      </View>

      <SectionCard title={t('Realized results by security')}>
        {realizedResults.length === 0 ? (
          <Block style={{ color: theme.pageTextSubdued }}>
            <Trans>No realized result yet.</Trans>
          </Block>
        ) : (
          <ScrollTable
            minWidth={880}
            columns={[
              { label: t('Security'), align: 'left' },
              { label: t('Status'), align: 'left' },
              { label: t('Quantity sold') },
              { label: t('Cost of sold shares') },
              { label: t('Sale proceeds') },
              { label: t('Realized result') },
              { label: t('Dividends') },
              { label: t('Total result') },
            ]}
          >
            <tbody>
              {realizedResults.map(result => {
                const security = securityByPayeeId.get(result.payeeId);
                const total = result.realizedGain + result.dividends;
                const realizedFraction = peaRealizedFraction(result);
                return (
                  <tr key={result.payeeId} style={rowStyle}>
                    <td style={{ ...cellStyle, textAlign: 'left' }}>
                      <View style={{ gap: 0, minWidth: 0 }}>
                        <Block
                          style={{
                            fontWeight: 600,
                            color: theme.pageText,
                            lineHeight: 1.35,
                          }}
                        >
                          {payeeName(result.payeeId)}
                        </Block>
                        {(security?.isin || security?.ticker) && (
                          <Block style={cellSubStyle}>
                            {[security?.isin, security?.ticker]
                              .filter(Boolean)
                              .join(' · ')}
                          </Block>
                        )}
                      </View>
                    </td>
                    <td
                      style={{
                        ...cellStyle,
                        textAlign: 'left',
                        color: theme.pageTextSubdued,
                      }}
                    >
                      {result.quantity > 0 ? t('Still held') : t('Fully sold')}
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>
                        {(result.soldQuantity ?? 0) > 0
                          ? formatters.decimal(result.soldQuantity)
                          : DASH}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>
                        {(result.soldCost ?? 0) > 0
                          ? money(result.soldCost)
                          : DASH}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>
                        {(result.soldQuantity ?? 0) > 0
                          ? money(result.saleProceeds ?? 0)
                          : DASH}
                      </FinancialText>
                    </td>
                    <td style={cellStyle}>
                      <View style={{ alignItems: 'flex-end', gap: 0 }}>
                        <FinancialText
                          style={{
                            color: signColor(peaSign(result.realizedGain)),
                          }}
                        >
                          {money(result.realizedGain, true)}
                        </FinancialText>
                        {realizedFraction != null && (
                          <Block style={cellSubStyle}>
                            {signedPercent(realizedFraction)}
                          </Block>
                        )}
                      </View>
                    </td>
                    <td style={cellStyle}>
                      <FinancialText>{money(result.dividends)}</FinancialText>
                    </td>
                    <td style={cellStyle}>
                      <FinancialText
                        style={{
                          fontWeight: 600,
                          color: signColor(peaSign(total)),
                        }}
                      >
                        {money(total, true)}
                      </FinancialText>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={totalRowStyle}>
                <th
                  scope="row"
                  style={{ ...cellStyle, textAlign: 'left', fontWeight: 600 }}
                >
                  <Trans>Total</Trans>
                </th>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>{DASH}</td>
                <td style={cellStyle}>
                  <FinancialText style={{ fontWeight: 600 }}>
                    {money(realizedTotals.soldCost)}
                  </FinancialText>
                </td>
                <td style={cellStyle}>
                  <FinancialText style={{ fontWeight: 600 }}>
                    {money(realizedTotals.saleProceeds)}
                  </FinancialText>
                </td>
                <td style={cellStyle}>
                  <View style={{ alignItems: 'flex-end', gap: 0 }}>
                    <FinancialText
                      style={{
                        fontWeight: 600,
                        color: signColor(peaSign(realizedTotals.realizedGain)),
                      }}
                    >
                      {money(realizedTotals.realizedGain, true)}
                    </FinancialText>
                    {realizedTotals.soldCost > 0 && (
                      <Block style={cellSubStyle}>
                        {signedPercent(
                          realizedTotals.realizedGain / realizedTotals.soldCost,
                        )}
                      </Block>
                    )}
                  </View>
                </td>
                <td style={cellStyle}>
                  <FinancialText style={{ fontWeight: 600 }}>
                    {money(realizedTotals.dividends)}
                  </FinancialText>
                </td>
                <td style={cellStyle}>
                  <FinancialText
                    style={{
                      fontWeight: 600,
                      color: signColor(peaSign(realizedTotals.total)),
                    }}
                  >
                    {money(realizedTotals.total, true)}
                  </FinancialText>
                </td>
              </tr>
            </tfoot>
          </ScrollTable>
        )}
        <Block
          style={{
            fontSize: 12,
            color: theme.pageTextSubdued,
            lineHeight: 1.5,
          }}
        >
          <Trans>
            Sales are valued at the average cost (PRU) at the time of sale,
            purchase and sale fees included. The total result adds the dividends
            received for the security. Rows are sorted by total result, worst
            first.
          </Trans>
        </Block>
      </SectionCard>

      {summary.malformed.length > 0 && (
        <SectionCard title={t('Malformed transactions')}>
          <Block style={{ color: theme.warningText, lineHeight: 1.45 }}>
            {t(
              '{{count}} transaction(s) are excluded from the calculations until their tags are fixed:',
              { count: summary.malformed.length },
            )}
          </Block>
          {malformedReasons.map(reason => (
            <Block
              key={reason.code}
              style={{ fontSize: 12, color: theme.warningText }}
            >
              {t('{{label}} × {{count}}', {
                label: parseErrorLabel(reason.code, t),
                count: reason.count,
              })}
            </Block>
          ))}
        </SectionCard>
      )}

      <SectionCard title={t('Limits and method')}>
        <LimitLine>
          <Trans>
            Cash is calculated from the tagged operations (deposits,
            withdrawals, purchases, sales and dividends); it is not read from
            the bank account balance.
          </Trans>
        </LimitLine>
        <LimitLine>
          <Trans>
            Quotes come from Yahoo Finance through the configured quotes proxy
            and may be delayed; a position without a quote is never valued at
            its average cost.
          </Trans>
        </LimitLine>
        <LimitLine>
          <Trans>This card is a tracking tool, not investment advice.</Trans>
        </LimitLine>
      </SectionCard>
    </View>
  );
}

const sectionTitleStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: theme.pageTextSubdued,
  textTransform: 'uppercase',
  letterSpacing: 0.4,
  lineHeight: 1.4,
};

const cellStyle: CSSProperties = {
  padding: '7px 8px',
  textAlign: 'right',
  verticalAlign: 'top',
  color: theme.pageText,
  lineHeight: 1.4,
  whiteSpace: 'nowrap',
};

const cellSubStyle: CSSProperties = {
  fontSize: 11,
  color: theme.pageTextSubdued,
  lineHeight: 1.35,
  whiteSpace: 'nowrap',
};

const rowStyle: CSSProperties = {
  borderTop: `1px solid ${theme.tableBorder}`,
};

const totalRowStyle: CSSProperties = {
  borderTop: `2px solid ${theme.tableBorderSeparator}`,
};

function SectionCard({
  title,
  style,
  children,
}: {
  title?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        gap: 10,
        padding: 14,
        borderRadius: 6,
        border: `1px solid ${theme.tableBorder}`,
        backgroundColor: theme.cardBackground,
        flexShrink: 0,
        ...style,
      }}
    >
      {title && <Block style={sectionTitleStyle}>{title}</Block>}
      {children}
    </View>
  );
}

function KpiCard({
  label,
  value,
  detail,
  sign,
}: {
  label: string;
  value: string;
  detail?: string | null;
  sign?: PeaSign;
}) {
  return (
    <View
      style={{
        flex: '1 1 180px',
        minWidth: 160,
        gap: 3,
        padding: 12,
        borderRadius: 6,
        border: `1px solid ${theme.tableBorder}`,
        backgroundColor: theme.cardBackground,
      }}
    >
      <Block style={sectionTitleStyle}>{label}</Block>
      <FinancialText
        style={{
          ...styles.largeText,
          lineHeight: 1.3,
          color: sign ? signColor(sign) : theme.pageText,
        }}
      >
        {value}
      </FinancialText>
      {detail && (
        <Block
          style={{
            fontSize: 12,
            lineHeight: 1.45,
            color: theme.pageTextSubdued,
          }}
        >
          {detail}
        </Block>
      )}
    </View>
  );
}

type MiniTableRow = {
  label: string;
  value: string;
  sign?: PeaSign;
  bold?: boolean;
};

function MiniTable({
  caption,
  rows,
  total,
}: {
  caption: string;
  rows: MiniTableRow[];
  total: MiniTableRow;
}) {
  const renderRow = (row: MiniTableRow, isTotal: boolean) => (
    <View
      key={row.label}
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        gap: 12,
        paddingTop: isTotal ? 7 : 3,
        paddingBottom: isTotal ? 0 : 3,
        borderTop: isTotal
          ? `2px solid ${theme.tableBorderSeparator}`
          : `1px solid ${theme.tableBorder}`,
      }}
    >
      <Block
        style={{
          color: theme.pageText,
          fontWeight: isTotal || row.bold ? 600 : 400,
          lineHeight: 1.4,
        }}
      >
        {row.label}
      </Block>
      <FinancialText
        style={{
          fontWeight: isTotal || row.bold ? 600 : 400,
          color: row.sign ? signColor(row.sign) : theme.pageText,
          whiteSpace: 'nowrap',
        }}
      >
        {row.value}
      </FinancialText>
    </View>
  );
  return (
    <View style={{ flex: '1 1 260px', minWidth: 0, gap: 2 }}>
      <Block
        style={{
          fontSize: 12,
          fontWeight: 600,
          color: theme.pageTextSubdued,
          lineHeight: 1.4,
          marginBottom: 4,
        }}
      >
        {caption}
      </Block>
      {rows.map(row => renderRow(row, false))}
      {renderRow(total, true)}
    </View>
  );
}

type ScrollTableColumn = {
  label: string;
  align?: 'left' | 'right';
};

// Wide tables keep every column readable and scroll horizontally
// inside their card on narrow widths, instead of squeezing columns
// into overlap or leaving a void in the middle.
function ScrollTable({
  minWidth,
  columns,
  children,
}: {
  minWidth: number;
  columns: ScrollTableColumn[];
  children: ReactNode;
}) {
  return (
    <View
      style={{
        ...styles.horizontalScrollbar,
        overflowX: 'auto',
        flexShrink: 0,
      }}
    >
      <table
        style={{
          width: '100%',
          minWidth,
          borderCollapse: 'collapse',
          fontSize: 13,
        }}
      >
        <thead>
          <tr>
            {columns.map(column => (
              <th
                key={column.label}
                scope="col"
                style={{
                  padding: '4px 8px',
                  textAlign: column.align ?? 'right',
                  fontSize: 11,
                  fontWeight: 600,
                  color: theme.pageTextSubdued,
                  textTransform: 'uppercase',
                  letterSpacing: 0.4,
                  whiteSpace: 'nowrap',
                  lineHeight: 1.4,
                }}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        {children}
      </table>
    </View>
  );
}

function MovementRow({
  entry,
  payeeName,
  formatters,
}: {
  entry: PeaRecentTransaction;
  payeeName: (payeeId: string) => string;
  formatters: PeaFormatters;
}) {
  const { t } = useTranslation();
  const detail =
    entry.quantity != null && entry.price != null
      ? t('{{quantity}} × {{price}}', {
          quantity: formatters.decimal(entry.quantity),
          price: formatters.decimal(entry.price, 2),
        }) +
        (entry.fees > 0
          ? ` · ${t('fees {{fees}}', {
              fees: formatters.decimal(entry.fees, 2),
            })}`
          : '')
      : null;
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        paddingTop: 5,
        paddingBottom: 5,
        borderTop: `1px solid ${theme.tableBorder}`,
      }}
    >
      <View style={{ gap: 0, minWidth: 0 }}>
        <Block
          style={{
            color: theme.pageText,
            lineHeight: 1.4,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {operationLabel(entry.type, t)}
          {entry.payeeId ? ` · ${payeeName(entry.payeeId)}` : ''}
        </Block>
        <Block style={cellSubStyle}>
          {formatters.date(entry.date)}
          {detail ? ` · ${detail}` : ''}
        </Block>
      </View>
      <FinancialText style={{ color: theme.pageText, whiteSpace: 'nowrap' }}>
        {formatters.money(entry.amount, true)}
      </FinancialText>
    </View>
  );
}

function LimitLine({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Block style={{ color: theme.pageTextSubdued, lineHeight: 1.5 }}>
        {BULLET}
      </Block>
      <Block
        style={{ color: theme.pageTextSubdued, fontSize: 13, lineHeight: 1.5 }}
      >
        {children}
      </Block>
    </View>
  );
}

function operationLabel(type: PeaOperationType, t: TFunction): string {
  switch (type) {
    case 'achat':
      return t('Buy');
    case 'vente':
      return t('Sell');
    case 'dividende':
      return t('Dividend');
    case 'versement':
      return t('Deposit');
    case 'retrait':
      return t('Withdrawal');
    default:
      return type;
  }
}

type PeaHistoryChartPoint = {
  month: string;
  invested: number;
  value: number | null;
};

function PeaHistoryChart({
  points,
  currentValue,
  currentMonth,
  investedLabel,
  valueLabel,
  formatMoney,
  language,
}: {
  points: PeaHistoryChartPoint[];
  // Current total value in cents, appended as the latest point when
  // quotes are complete; null keeps the monthly series as is.
  currentValue: number | null;
  // Month of the latest quote, YYYY-MM; the current value point is
  // only appended for that month.
  currentMonth: string | null;
  investedLabel: string;
  valueLabel: string;
  formatMoney: (cents: number) => string;
  language: string;
}) {
  const data = points.map(point => ({
    month: point.month,
    invested: point.invested / 100,
    value: point.value == null ? null : point.value / 100,
  }));
  if (currentValue != null && currentMonth != null && data.length > 0) {
    const last = data[data.length - 1];
    if (last.month === currentMonth) {
      last.value = currentValue / 100;
    } else if (currentMonth > last.month) {
      data.push({
        month: currentMonth,
        invested: last.invested,
        value: currentValue / 100,
      });
    }
  }
  const monthLabel = (month: string) =>
    new Intl.DateTimeFormat(language, {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    }).format(new Date(`${month}-01T00:00:00.000Z`));
  const lastIndex = data.length - 1;
  const finalValue = [...data].reverse().find(point => point.value != null);
  const finalInvested = data[lastIndex];

  const endLabel = (color: string) => (props: LabelProps) => {
    if (props.index !== lastIndex || typeof props.value !== 'number') {
      return <g />;
    }
    const x = typeof props.x === 'number' ? props.x : 0;
    const y = typeof props.y === 'number' ? props.y : 0;
    return (
      <text
        x={x + 6}
        y={y}
        dy={4}
        textAnchor="start"
        fontSize={11}
        fontWeight={600}
        fill={color}
      >
        {formatMoney(Math.round(props.value * 100))}
      </text>
    );
  };

  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 18,
          flexShrink: 0,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 24,
              borderTop: `2px solid ${theme.chartQual1}`,
            }}
          />
          <Block style={{ fontSize: 12, color: theme.pageText }}>
            {valueLabel}
            {finalValue?.value != null
              ? ` · ${formatMoney(Math.round(finalValue.value * 100))}`
              : ''}
          </Block>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 24,
              borderTop: `2px dashed ${theme.pageTextSubdued}`,
            }}
          />
          <Block style={{ fontSize: 12, color: theme.pageText }}>
            {investedLabel}
            {finalInvested
              ? ` · ${formatMoney(Math.round(finalInvested.invested * 100))}`
              : ''}
          </Block>
        </View>
      </View>
      <View style={{ height: 240, flexShrink: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 104, bottom: 0, left: 4 }}
          >
            <CartesianGrid stroke={theme.tableBorder} strokeDasharray="3 3" />
            <XAxis
              dataKey="month"
              tickFormatter={monthLabel}
              tick={{ fill: theme.pageTextSubdued, fontSize: 11 }}
              minTickGap={40}
            />
            <YAxis
              tickFormatter={value =>
                new Intl.NumberFormat(language, {
                  notation: 'compact',
                  maximumFractionDigits: 1,
                }).format(value)
              }
              tick={{ fill: theme.pageTextSubdued, fontSize: 11 }}
              width={52}
              domain={['auto', 'auto']}
            />
            <ChartTooltip
              formatter={(value, name) => [
                formatMoney(Math.round(Number(value) * 100)),
                name,
              ]}
              labelFormatter={month => monthLabel(String(month))}
              contentStyle={{
                backgroundColor: theme.menuBackground,
                border: `1px solid ${theme.tableBorder}`,
                color: theme.menuItemText,
              }}
            />
            <Line
              type="monotone"
              dataKey="invested"
              name={investedLabel}
              stroke={theme.pageTextSubdued}
              strokeDasharray="5 4"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
            >
              <LabelList
                dataKey="invested"
                content={endLabel(theme.pageTextSubdued)}
              />
            </Line>
            <Line
              type="monotone"
              dataKey="value"
              name={valueLabel}
              stroke={theme.chartQual1}
              strokeWidth={2}
              dot={false}
              connectNulls={false}
            >
              <LabelList dataKey="value" content={endLabel(theme.chartQual1)} />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </View>
    </View>
  );
}

function signColor(sign: PeaSign) {
  switch (sign) {
    case 'positive':
      return theme.reportsNumberPositive;
    case 'negative':
      return theme.reportsNumberNegative;
    default:
      return theme.reportsNumberNeutral;
  }
}

function configErrorLabel(
  code: PeaConfigErrorCode,
  t: (key: string) => string,
): string {
  switch (code) {
    case 'invalid-json':
      return t('The securities mapping is not valid JSON.');
    case 'invalid-shape':
      return t('The securities mapping has an unexpected shape.');
    case 'unsupported-version':
      return t('The securities mapping version is not supported.');
    case 'missing-payee-id':
      return t('A security is missing its payee.');
    case 'missing-ticker':
      return t('A security is missing its ticker.');
    case 'invalid-ticker':
      return t('A security has an invalid ticker.');
    case 'invalid-isin':
      return t('A security has an invalid ISIN.');
    case 'duplicate-payee':
      return t('A payee is mapped to several securities.');
    case 'duplicate-ticker':
      return t('A ticker is mapped to several payees.');
    case 'invalid-quotes-url':
      return t('The quotes proxy URL is invalid.');
    default:
      return code;
  }
}

function parseErrorLabel(
  code: PeaParseErrorCode,
  t: (key: string) => string,
): string {
  switch (code) {
    case 'missing-operation':
      return t('Missing operation tag');
    case 'multiple-operations':
      return t('Several operation tags');
    case 'duplicate-tag':
      return t('Duplicated structured tag');
    case 'missing-quantity':
      return t('Missing #qte: tag');
    case 'missing-price':
      return t('Missing #cours: tag');
    case 'forbidden-tag':
      return t('Structured tag not allowed for this operation');
    case 'invalid-number':
      return t('Invalid number in a structured tag');
    case 'non-positive-quantity':
      return t('Quantity must be positive');
    case 'non-positive-price':
      return t('Price must be positive');
    case 'negative-fees':
      return t('Fees must not be negative');
    case 'sign-mismatch':
      return t('Amount sign does not match the operation');
    case 'amount-mismatch':
      return t('Amount does not match quantity × price ± fees');
    case 'missing-payee':
      return t('Missing payee');
    case 'oversell':
      return t('Sale larger than the quantity held');
    default:
      return code;
  }
}

function quoteUnavailableLabel(
  failure: PeaQuoteFailure | undefined,
  isMapped: boolean,
  t: TFunction,
): string {
  if (failure) {
    return t('Quote unavailable ({{ticker}}: {{reason}})', {
      ticker: failure.ticker,
      reason: quoteFailureReasonLabel(failure.reason, failure.detail, t),
    });
  }
  if (!isMapped) {
    return t('Quote unavailable (no ticker mapped)');
  }
  return t('Quote unavailable');
}

function quoteFailureReasonLabel(
  reason: PeaQuoteFailureReason,
  detail: string | null,
  t: TFunction,
): string {
  switch (reason) {
    case 'http-error':
      return t('HTTP {{status}}', { status: detail ?? '' });
    case 'network-error':
      return t('network error');
    case 'timeout':
      return t('timeout');
    case 'invalid-response':
      return t('invalid response');
    case 'yahoo-error':
      return detail
        ? t('Yahoo error {{code}}', { code: detail })
        : t('Yahoo error');
    case 'no-price':
      return t('no price in response');
    case 'unsupported-currency':
      return t('currency {{currency}} is not EUR', {
        currency: detail ?? '',
      });
    default:
      return reason;
  }
}
