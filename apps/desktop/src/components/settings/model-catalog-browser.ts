/**
 * Pure helpers for the models.dev catalog browser: price formatting and
 * which configured services a catalog model can be added to.
 */
import { OAUTH_AUTH_KIND, type ModelCatalogEntry, type ProviderPublic } from "@pi-desktop/shared";

/**
 * USD per 1M tokens as models.dev publishes it. Absent stays absent (the
 * caller shows its "not published" copy); a published 0 is a real free tier
 * and must not collapse into the absent case.
 */
export function formatCatalogPrice(value: number | undefined): string | null {
  if (value === undefined || !Number.isFinite(value) || value < 0) return null;
  if (value === 0) return "$0";
  // Sub-cent prices (cache reads, small models) need the extra digits;
  // trimming trailing zeros keeps $5.00 reading as $5.
  const text = value < 0.01 ? value.toFixed(4) : value.toFixed(2);
  return `$${text.replace(/\.?0+$/, "")}`;
}

/** "in $5 · out $25" parts that are actually published, in display order. */
export function catalogPriceParts(
  entry: Pick<ModelCatalogEntry, "cost">,
  labels: { input: string; output: string; cacheRead: string },
): string[] {
  const parts: string[] = [];
  const input = formatCatalogPrice(entry.cost?.input);
  const output = formatCatalogPrice(entry.cost?.output);
  const cacheRead = formatCatalogPrice(entry.cost?.cacheRead);
  if (input) parts.push(`${labels.input} ${input}`);
  if (output) parts.push(`${labels.output} ${output}`);
  if (cacheRead) parts.push(`${labels.cacheRead} ${cacheRead}`);
  return parts;
}

/**
 * Services a catalog model can be added to with one click: rows the user
 * owns. Plugin-declared rows are read-only (the plugin refreshes them) and
 * vendor-account rows take their models from the account editor, so neither
 * accepts a models[] write from here.
 */
export function catalogAddTargets(
  providers: readonly ProviderPublic[],
): ProviderPublic[] {
  return providers.filter(
    (provider) => !provider.ownerPluginId && provider.authKind !== OAUTH_AUTH_KIND,
  );
}

/** Whether the target already lists this wire id (case-insensitive). */
export function providerHasModel(
  provider: Pick<ProviderPublic, "models">,
  modelId: string,
): boolean {
  const wanted = modelId.trim().toLowerCase();
  return provider.models.some((model) => model.id.trim().toLowerCase() === wanted);
}
