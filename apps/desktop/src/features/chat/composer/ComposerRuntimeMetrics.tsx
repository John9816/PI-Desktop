import type { TFunction } from "i18next";
import type { ComposerRuntimeMetrics as RuntimeMetrics } from "../../../lib/composer-placeholder-metrics";

/**
 * TTFT / TPS for the current (or most recent) run, kept visible in the
 * toolbar. The placeholder carries the same figures while streaming, but it
 * disappears as soon as the user types a draft or the run ends; this chip
 * does not. Renders nothing until a run has produced a measurement.
 */
export function ComposerRuntimeMetrics({
  t,
  metrics,
}: {
  t: TFunction;
  metrics?: RuntimeMetrics;
}) {
  if (!metrics || (metrics.ttftMs === undefined && metrics.tps === undefined)) {
    return null;
  }
  const label =
    metrics.ttftMs === undefined
      ? `TPS ${t(
          metrics.estimated
            ? "chat.usageThroughputEstimated"
            : "chat.usageThroughput",
          { count: metrics.tps },
        )}`
      : metrics.tps === undefined
        ? t("chat.placeholderRuntimeMetricsTpsWaiting", {
            seconds: (metrics.ttftMs / 1000).toFixed(1),
          })
        : t(
            metrics.estimated
              ? "chat.placeholderRuntimeMetricsEstimated"
              : "chat.placeholderRuntimeMetrics",
            {
              seconds: (metrics.ttftMs / 1000).toFixed(1),
              tps: metrics.tps,
            },
          );
  return (
    <span
      className="composer-runtime-metrics"
      data-estimated={metrics.estimated ? "true" : undefined}
      title={label}
      aria-label={label}
    >
      {label}
    </span>
  );
}
