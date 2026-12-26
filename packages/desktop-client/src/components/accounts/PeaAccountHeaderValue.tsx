import { useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { peaAccountIdPref } from '@actual-app/core/shared/pea/config';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import {
  usePeaQuotes,
  usePeaSummary,
} from '#components/reports/reports/usePeaData';
import { useFormat } from '#hooks/useFormat';
import { useSyncedPref } from '#hooks/useSyncedPref';

import {
  isConfiguredPeaAccount,
  peaAccountHeaderAmounts,
} from './peaAccountHeaderValue';

// PEA line under the native balance in the account header: calculated
// cash and current PEA value (securities + cash). Only rendered on the
// account configured as the PEA account; other accounts mount nothing
// and fetch nothing. Quotes and summary come from the shared hooks
// (same TanStack Query keys as the dashboard card, five-minute
// refresh), and incomplete quotes show the value as unavailable rather
// than valued at average cost.

type PeaAccountHeaderValueProps = {
  accountId?: string;
};

export function PeaAccountHeaderValue({
  accountId,
}: PeaAccountHeaderValueProps) {
  const [configuredAccountIdPref] = useSyncedPref(peaAccountIdPref);

  if (!isConfiguredPeaAccount(accountId, configuredAccountIdPref)) {
    return null;
  }
  return <PeaAccountHeaderValueContent accountId={accountId} />;
}

function PeaAccountHeaderValueContent({ accountId }: { accountId: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { query: quotesQuery, config } = usePeaQuotes();
  const summaryQuery = usePeaSummary(quotesQuery.data?.quotesByPayeeId);

  const amounts = peaAccountHeaderAmounts(summaryQuery.data, accountId);
  const quotesEnabled =
    config.quotesUrl != null && config.securities.length > 0;
  // Ellipsis only while the first load is in flight; afterwards an
  // unreadable amount is reported as unavailable, never invented.
  const money = (cents: number | null, isLoading: boolean) =>
    cents != null
      ? format(Math.round(cents), 'financial')
      : isLoading
        ? '…'
        : t('Unavailable');

  return (
    <View style={{ flexShrink: 0 }} data-testid="pea-account-header-value">
      <PrivacyFilter>
        <FinancialText
          style={{
            fontSize: 14,
            lineHeight: 1.4,
            color: theme.pageTextSubdued,
          }}
        >
          {t('Cash: {{cash}} · PEA value: {{value}}', {
            cash: money(amounts.cash, summaryQuery.isPending),
            value: money(
              amounts.totalValue,
              summaryQuery.isPending ||
                (quotesEnabled && quotesQuery.isPending),
            ),
          })}
        </FinancialText>
      </PrivacyFilter>
    </View>
  );
}
