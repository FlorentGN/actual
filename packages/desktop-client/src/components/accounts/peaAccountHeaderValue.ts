// Pure derivations for the PEA line in the account header, kept out of
// the component so they can be unit tested without rendering. Amounts
// stay in cents until the component formats them.
//
// The summary response is read tolerantly: an older loot-core worker
// may serve fewer fields, and the header must show the affected amount
// as unavailable instead of crashing or inventing a value. In
// particular the total value is only reported when every open position
// is quoted; a position is never valued at its average cost.

export type PeaAccountHeaderAmounts = {
  // Calculated cash in cents, or null when it cannot be read.
  cash: number | null;
  // Securities plus cash in cents, or null without complete quotes.
  totalValue: number | null;
};

const UNAVAILABLE: PeaAccountHeaderAmounts = { cash: null, totalValue: null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// True only for the account configured as the PEA account in the
// synced preferences. The account is never guessed from its name.
export function isConfiguredPeaAccount(
  accountId: string | undefined,
  configuredAccountIdPref: string | null | undefined,
): accountId is string {
  return (
    accountId != null &&
    accountId !== '' &&
    configuredAccountIdPref != null &&
    configuredAccountIdPref.trim() === accountId
  );
}

export function peaAccountHeaderAmounts(
  data: unknown,
  accountId: string,
): PeaAccountHeaderAmounts {
  if (!isRecord(data)) {
    return UNAVAILABLE;
  }
  if (data.configured === false || data.accountMissing === true) {
    return UNAVAILABLE;
  }
  // Never show another account's amounts if the configuration changed
  // while the summary was in flight.
  if (isRecord(data.account) && data.account.id !== accountId) {
    return UNAVAILABLE;
  }
  const summary = data.summary;
  if (!isRecord(summary)) {
    return UNAVAILABLE;
  }

  const cash = finiteNumber(summary.cash);
  // quotesComplete is the handler's word on completeness. An older
  // worker without the field is only trusted when every position it
  // served carries a quoted value.
  const quotesComplete =
    summary.quotesComplete === true ||
    (summary.quotesComplete === undefined &&
      Array.isArray(summary.positions) &&
      summary.positions.every(
        position => isRecord(position) && finiteNumber(position.value) != null,
      ));

  return {
    cash,
    totalValue: quotesComplete ? finiteNumber(summary.totalValue) : null,
  };
}
