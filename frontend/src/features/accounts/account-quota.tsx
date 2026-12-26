import { useTranslation } from "react-i18next";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AccountDTO, DashboardQuotaDTO } from "@/features/accounts/accounts-api";
import { formatDateTime, formatNumber } from "@/shared/lib/format";

const currencyFormatters = new Map<string, Intl.NumberFormat>();

function formatUSDCents(cents: number, locale: string) {
  let formatter = currencyFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" });
    currencyFormatters.set(locale, formatter);
  }
  return formatter.format(cents / 100);
}

export function DashboardQuota({ quota, locale, windows }: { windows?: AccountDTO["quotaWindows"]; quota?: DashboardQuotaDTO; locale: string }) {
  const { t } = useTranslation();
  if (!quota) {
    const window = windows?.find(item => item.mode === "console" && item.source === "availability");
    if (window) {
      return <Tooltip><TooltipTrigger asChild><span className="text-xs text-emerald-700 dark:text-emerald-300">{t("accounts.consoleAvailabilityOnly")}</span></TooltipTrigger><TooltipContent className="max-w-80 space-y-1"><div>{t("accounts.consoleAvailabilityDescription")}</div>{window.syncedAt ? <div className="text-muted-foreground">{t("accounts.consoleAvailabilityCheckedAt", { time: formatDateTime(window.syncedAt, locale) })}</div> : null}</TooltipContent></Tooltip>;
    }
    return <span className="text-xs text-muted-foreground">{t("dashboardQuota.pending")}</span>;
  }
  const percent = quota.budgetCents > 0 ? quota.usedCents / quota.budgetCents * 100 : null;
  const progress = percent === null ? null : Math.min(100, percent);
  const percentText = percent === null ? null : `${formatNumber(percent, locale, 1)}%`;
  const reset = t("accounts.quotaResetAt", { time: formatDateTime(quota.resetAt, locale) });
  return (
    <div className="grid w-full min-w-0 gap-1 text-[11px]">
      <div className="flex items-center justify-between gap-2 tabular-nums">
        <span className="shrink-0 font-medium">{formatUSDCents(quota.usedCents, locale)} / {formatUSDCents(quota.budgetCents, locale)}</span>
        {percentText ? <span className="text-muted-foreground">{percentText}</span> : null}
      </div>
      {progress !== null ? (
        <div className="h-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={t("dashboardQuota.weekly")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={percentText ?? undefined}>
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      <span className="truncate text-muted-foreground" title={reset}>{reset}</span>
    </div>
  );
}
