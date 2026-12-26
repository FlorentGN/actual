import React, { useState } from 'react';
import type { ReactNode } from 'react';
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
  PeaParseErrorCode,
  PeaQuote,
  PeaSummary,
} from '@actual-app/core/shared/pea/types';
import type { PeaWidget } from '@actual-app/core/types/models';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import {
  CartesianGrid,
  Tooltip as ChartTooltip,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';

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
  peaDayChangeFraction,
  peaFractionOfInvested,
  peaGlobalResult,
  peaHistorySeries,
  peaMalformedReasonCounts,
  peaRealizedResults,
  peaSecuritiesValue,
  peaSign,
  peaUnrealizedFraction,
} from './peaDisplay';
import { fetchPeaQuoteHistory, fetchPeaQuotes } from './peaQuotes';
import type { PeaQuoteFailure, PeaQuoteFailureReason } from './peaQuotes';

// PEA tracking card (fork). One widget showing the whole PEA summary,
// mirroring the Grist "Suivi du PEA" dashboard: headline figures,
// control equation, allocation, open positions, realized results,
// cash, dividends and malformed transactions.
//
// Quotes come from the user-configured quotes proxy (see peaQuotes.ts):
// only tickers are sent, failures flag the affected line, and totals
// that need quotes are shown as unavailable rather than valued at
// average cost. Quotes refresh on open, from the header button and
// every five minutes while the dashboard is visible; the previous
// quotes stay on screen while a refetch is in flight.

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
  const { t } = useTranslation();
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
          }}
        >
          <ReportCardName
            name={meta?.name || t('PEA tracking')}
            isEditing={nameMenuOpen}
            onChange={newName => {
              onMetaChange({ ...meta, name: newName });
              setNameMenuOpen(false);
            }}
            onClose={() => setNameMenuOpen(false)}
          />
          <Button
            variant="bare"
            aria-label={t('Refresh quotes')}
            isDisabled={isRefreshing}
            onPress={refresh}
          >
            <AnimatedRefresh
              animating={isRefreshing}
              iconStyle={{ color: theme.pageTextSubdued }}
            />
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
    <View style={{ gap: 16, marginTop: 10 }}>
      {data.configErrors.length > 0 && (
        <View style={{ gap: 2 }}>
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

  const globalResult = peaGlobalResult(summary);
  const securitiesValue = peaSecuritiesValue(summary);
  const allocationRows = peaAllocationRows(summary);
  const realizedResults = peaRealizedResults(summary);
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
  // data.history can be undefined when the budget worker still serves
  // a handler from before the field existed; skip the chart then.
  const historySeries = peaHistorySeries(data.history ?? [], closesByPayeeId);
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

  const money = (cents: number | null, signed = false) =>
    cents == null
      ? t('Unavailable')
      : format(Math.round(cents), signed ? 'financial-with-sign' : 'financial');
  const percent = (fraction: number | null) =>
    fraction == null
      ? t('Unavailable')
      : new Intl.NumberFormat(i18n.language, {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(fraction);
  const signedPercent = (fraction: number | null) =>
    fraction == null
      ? null
      : new Intl.NumberFormat(i18n.language, {
          style: 'percent',
          maximumFractionDigits: 1,
          signDisplay: 'exceptZero',
        }).format(fraction);
  const decimal = (value: number, maximumFractionDigits = 4) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits }).format(
      value,
    );

  return (
    <View style={{ gap: 16 }}>
      {latestQuoteTimestamp && (
        <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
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
      {quoteFailures.length > 0 && (
        <Block style={{ color: theme.warningText, fontSize: 12 }}>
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
        <Block style={{ color: theme.pageTextSubdued, fontSize: 12 }}>
          <Trans>
            Set the quotes proxy URL in the settings to fetch quotes.
          </Trans>
        </Block>
      )}
      {data.config.quotesUrl != null && data.config.securities.length === 0 && (
        <Block style={{ color: theme.pageTextSubdued, fontSize: 12 }}>
          <Trans>Map payees to tickers in the settings to fetch quotes.</Trans>
        </Block>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <HeadlineFigure
          label={t('Total invested')}
          value={money(summary.invested)}
        />
        <HeadlineFigure
          label={t('Current value')}
          value={
            summary.quotesComplete
              ? money(summary.totalValue)
              : t('Unavailable')
          }
          detail={
            summary.quotesComplete && globalResult != null
              ? signedPercent(peaFractionOfInvested(summary, globalResult))
              : null
          }
          sign={
            summary.quotesComplete && globalResult != null
              ? peaSign(globalResult)
              : undefined
          }
        />
        <HeadlineFigure
          label={t('Realized gain/loss')}
          value={money(summary.realizedGain, true)}
          detail={signedPercent(
            peaFractionOfInvested(summary, summary.realizedGain),
          )}
          sign={peaSign(summary.realizedGain)}
        />
        <HeadlineFigure
          label={t('Unrealized gain/loss')}
          value={
            summary.quotesComplete
              ? money(summary.unrealizedGain, true)
              : t('Unavailable')
          }
          detail={
            summary.quotesComplete
              ? signedPercent(
                  peaFractionOfInvested(summary, summary.unrealizedGain),
                )
              : null
          }
          sign={
            summary.quotesComplete ? peaSign(summary.unrealizedGain) : undefined
          }
        />
      </View>

      {historySeries.points.length > 1 && (
        <Section title={t('Value vs invested')}>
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
            <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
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
        </Section>
      )}

      <Section title={t('Overview')}>
        <Row
          label={t('Invested + global result = current value')}
          value={
            globalResult == null
              ? t('Unavailable without quotes')
              : `${money(summary.invested)} + ${money(globalResult, true)} = ${money(summary.totalValue)}`
          }
          detail={
            globalResult == null
              ? undefined
              : (signedPercent(peaFractionOfInvested(summary, globalResult)) ??
                undefined)
          }
          sign={globalResult == null ? undefined : peaSign(globalResult)}
        />
        <Row label={t('Securities')} value={money(securitiesValue)} />
        <Row label={t('Cash')} value={money(summary.cash)} />
        <Row label={t('Dividends received')} value={money(summary.dividends)} />
        {summary.dayContribution != null && (
          <Row
            label={t('Day contribution')}
            value={money(summary.dayContribution, true)}
            sign={peaSign(summary.dayContribution)}
          />
        )}
      </Section>

      {summary.quotesComplete && allocationRows.length > 0 && (
        <Section title={t('Allocation')}>
          {allocationRows.map(row => (
            <View
              key={row.payeeId ?? 'cash'}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Block
                style={{
                  width: 170,
                  color: theme.pageText,
                  lineHeight: 1.4,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.payeeId ? payeeName(row.payeeId) : t('Cash')}
              </Block>
              <View
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.menuBackground,
                }}
              >
                <View
                  style={{
                    height: '100%',
                    borderRadius: 4,
                    backgroundColor: theme.pillBorderDark,
                    width: `${Math.max(0, Math.min(100, row.fraction * 100))}%`,
                  }}
                />
              </View>
              <FinancialText style={{ width: 60, textAlign: 'right' }}>
                {percent(row.fraction)}
              </FinancialText>
            </View>
          ))}
        </Section>
      )}

      <Section title={t('Open positions')}>
        {summary.positions.length === 0 ? (
          <Block style={{ color: theme.pageTextSubdued }}>
            <Trans>No open position.</Trans>
          </Block>
        ) : (
          <>
            {summary.positions.map(position => {
              const security = securityByPayeeId.get(position.payeeId);
              const dayFraction = peaDayChangeFraction(position);
              const unrealizedFraction = peaUnrealizedFraction(position);
              const name = (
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
                  {security?.isin && (
                    <Block
                      style={{
                        fontSize: 11,
                        color: theme.pageTextSubdued,
                        lineHeight: 1.35,
                      }}
                    >
                      {security.isin}
                    </Block>
                  )}
                </View>
              );
              return (
                <View
                  key={position.payeeId}
                  style={{
                    gap: 3,
                    paddingBottom: 10,
                    flexShrink: 0,
                    borderBottom: `1px solid ${theme.tableBorder}`,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 10,
                    }}
                  >
                    {position.quote ? (
                      <Tooltip
                        content={t('Quote {{quote}} ({{source}}) · {{time}}', {
                          quote: decimal(position.quote.price, 2),
                          source: position.quote.source,
                          time: new Intl.DateTimeFormat(i18n.language, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          }).format(new Date(position.quote.timestamp)),
                        })}
                      >
                        {name}
                      </Tooltip>
                    ) : (
                      name
                    )}
                    <View style={{ alignItems: 'flex-end', gap: 0 }}>
                      <FinancialText style={{ lineHeight: 1.35 }}>
                        {money(position.value)}
                      </FinancialText>
                      <Block
                        style={{
                          fontSize: 11,
                          color: theme.pageTextSubdued,
                          lineHeight: 1.35,
                        }}
                      >
                        {percent(position.allocation)}
                      </Block>
                    </View>
                  </View>
                  <Block
                    style={{
                      fontSize: 12,
                      color: theme.pageTextSubdued,
                      lineHeight: 1.45,
                    }}
                  >
                    {t(
                      'Quantity {{quantity}} · Average cost {{averageCost}} · {{quote}}',
                      {
                        quantity: decimal(position.quantity),
                        averageCost: decimal(position.averageCost, 2),
                        quote: position.quote
                          ? t('Quote {{quote}} ({{source}})', {
                              quote: decimal(position.quote.price, 2),
                              source: position.quote.source,
                            })
                          : quoteUnavailableLabel(
                              failureByPayeeId.get(position.payeeId),
                              mappedPayeeIds.has(position.payeeId),
                              t,
                            ),
                      },
                    )}
                  </Block>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      gap: 10,
                      fontSize: 12,
                    }}
                  >
                    <Block
                      style={{
                        color:
                          position.dayContribution == null
                            ? theme.pageTextSubdued
                            : signColor(peaSign(position.dayContribution)),
                        lineHeight: 1.45,
                      }}
                    >
                      {position.dayContribution != null
                        ? t('Day {{percent}} · {{amount}}', {
                            percent: signedPercent(dayFraction) ?? '',
                            amount: money(position.dayContribution, true),
                          })
                        : position.quote
                          ? t('Day contribution unavailable')
                          : ''}
                    </Block>
                    <FinancialText
                      style={{
                        color:
                          position.unrealizedGain == null
                            ? theme.pageTextSubdued
                            : signColor(peaSign(position.unrealizedGain)),
                        lineHeight: 1.45,
                        textAlign: 'right',
                      }}
                    >
                      {position.unrealizedGain == null
                        ? t('Unrealized gain/loss unavailable')
                        : `${money(position.unrealizedGain, true)}${unrealizedFraction != null ? ` (${signedPercent(unrealizedFraction)})` : ''}`}
                    </FinancialText>
                  </View>
                </View>
              );
            })}
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 10,
                paddingTop: 2,
                flexShrink: 0,
              }}
            >
              <Block style={{ fontWeight: 600, color: theme.pageText }}>
                <Trans>Total (securities + cash)</Trans>
              </Block>
              <FinancialText style={{ fontWeight: 600 }}>
                {summary.quotesComplete
                  ? money(summary.totalValue)
                  : t('Unavailable')}
              </FinancialText>
            </View>
          </>
        )}
      </Section>

      <Section title={t('Realized results by security')}>
        {realizedResults.length === 0 ? (
          <Block style={{ color: theme.pageTextSubdued }}>
            <Trans>No realized result yet.</Trans>
          </Block>
        ) : (
          realizedResults.map(result => (
            <Row
              key={result.payeeId}
              label={
                result.quantity > 0
                  ? t('{{name}} (still held)', {
                      name: payeeName(result.payeeId),
                    })
                  : payeeName(result.payeeId)
              }
              value={money(result.realizedGain + result.dividends, true)}
              sign={peaSign(result.realizedGain + result.dividends)}
              detail={t('Sales {{sales}} · Dividends {{dividends}}', {
                sales: money(result.realizedGain, true),
                dividends: money(result.dividends),
              })}
            />
          ))
        )}
      </Section>

      {summary.malformed.length > 0 && (
        <Section title={t('Malformed transactions')}>
          <Block style={{ color: theme.warningText }}>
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
        </Section>
      )}
    </View>
  );
}

function HeadlineFigure({
  label,
  value,
  detail,
  sign,
}: {
  label: string;
  value: string;
  detail?: string | null;
  sign?: 'positive' | 'negative' | 'neutral';
}) {
  return (
    <View
      style={{
        minWidth: 150,
        flex: 1,
        gap: 2,
        padding: 12,
        borderRadius: 6,
        border: `1px solid ${theme.tableBorder}`,
        backgroundColor: theme.cardBackground,
        flexShrink: 0,
      }}
    >
      <Block
        style={{ fontSize: 12, color: theme.pageTextSubdued, lineHeight: 1.4 }}
      >
        {label}
      </Block>
      <FinancialText
        style={{
          ...styles.largeText,
          fontWeight: 500,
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
            lineHeight: 1.4,
            color: sign ? signColor(sign) : theme.pageTextSubdued,
          }}
        >
          {detail}
        </Block>
      )}
    </View>
  );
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

  return (
    <View style={{ height: 220, flexShrink: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 8, right: 12, bottom: 0, left: 4 }}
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
          />
          <Line
            type="monotone"
            dataKey="value"
            name={valueLabel}
            stroke={theme.chartQual1}
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8, flexShrink: 0 }}>
      <Block
        style={{
          fontSize: 12,
          fontWeight: 600,
          color: theme.pageTextSubdued,
          textTransform: 'uppercase',
        }}
      >
        {title}
      </Block>
      {children}
    </View>
  );
}

function Row({
  label,
  value,
  detail,
  sign,
}: {
  label: string;
  value: string;
  detail?: string;
  sign?: 'positive' | 'negative' | 'neutral';
}) {
  return (
    <View
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}
    >
      <View>
        <Block style={{ color: theme.pageText }}>{label}</Block>
        {detail && (
          <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
            {detail}
          </Block>
        )}
      </View>
      <FinancialText style={{ color: sign ? signColor(sign) : theme.pageText }}>
        {value}
      </FinancialText>
    </View>
  );
}

function signColor(sign: 'positive' | 'negative' | 'neutral') {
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
