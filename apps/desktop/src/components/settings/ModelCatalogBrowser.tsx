/**
 * models.dev catalog browser: search every published provider/model in the
 * local snapshot, compare published prices, and add a model to one of the
 * user's own services in one click.
 *
 * Reads go through `searchModelCatalog`, a snapshot read in the main
 * process: browsing works offline on the bundled catalog, and a failed
 * refresh degrades to whatever snapshot is already loaded. Adding appends
 * a binding seeded from the catalog record (limits/thinking levels) to the
 * chosen service; it never creates a service or stores a key, so a model
 * whose publisher the user has no account with still needs that service
 * configured first.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  bindingForCustomModel,
  bindingForCustomModelInfo,
  formatCompactTokenCount,
  type ModelCatalogEntry,
  type ProviderPublic,
} from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { Button, Input } from "../ui";
import { IconPlus, IconSearch } from "../icons";
import { SettingsMenuSelect } from "./SettingsMenuSelect";
import {
  catalogAddTargets,
  catalogPriceParts,
  providerHasModel,
} from "./model-catalog-browser";

const PAGE_LIMIT = 50;

export function ModelCatalogBrowser({
  providers,
  onAdded,
  showToast,
}: {
  providers: readonly ProviderPublic[];
  onAdded: () => Promise<void> | void;
  showToast: (message: string, options?: { variant?: "success" | "error" }) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<ModelCatalogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const targets = useMemo(() => catalogAddTargets(providers), [providers]);
  const target = targets.find((provider) => provider.id === targetId) ?? targets[0] ?? null;

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const result = await api.searchModelCatalog({ query, limit: PAGE_LIMIT });
          if (requestSeq.current !== seq) return;
          setEntries(result.entries);
          setTotal(result.total);
          setFailed(false);
        } catch {
          if (requestSeq.current !== seq) return;
          setEntries([]);
          setTotal(0);
          setFailed(true);
        } finally {
          if (requestSeq.current === seq) setLoading(false);
        }
      })();
    }, query ? 200 : 0);
    return () => clearTimeout(timer);
  }, [query]);

  const addModel = async (entry: ModelCatalogEntry) => {
    if (!target || addingKey) return;
    const key = `${entry.providerKey}:${entry.modelId}`;
    setAddingKey(key);
    try {
      // Seed the binding from this publisher's catalog record so limits and
      // thinking levels arrive with the id; a lookup miss still adds the id.
      const { info } = await api.lookupProviderModel({
        modelId: entry.modelId,
        providerId: target.id,
        vendorKey: entry.providerKey,
        baseUrl: target.baseUrl,
      }).catch(() => ({ info: null }));
      const binding = info
        ? bindingForCustomModelInfo(entry.modelId, info)
        : bindingForCustomModel(entry.modelId);
      await api.updateProvider({
        id: target.id,
        models: [...target.models, binding],
      });
      await onAdded();
      showToast(
        t("settings.catalogAddSuccess", { model: entry.modelId, provider: target.name }),
        { variant: "success" },
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("settings.catalogAddFailed"), {
        variant: "error",
      });
    } finally {
      setAddingKey(null);
    }
  };

  return (
    <div className="model-catalog-browser">
      <div className="model-catalog-browser-controls">
        <div className="provider-models-search-wrap model-catalog-search-wrap">
          <IconSearch size={13} aria-hidden />
          <Input
            className="provider-models-search"
            value={query}
            placeholder={t("settings.catalogSearchPlaceholder")}
            aria-label={t("settings.catalogSearchPlaceholder")}
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {targets.length > 0 ? (
          <SettingsMenuSelect
            value={target?.id ?? ""}
            options={targets.map((provider) => ({ id: provider.id, label: provider.name }))}
            onChange={setTargetId}
            label={t("settings.catalogAddTo")}
          />
        ) : null}
      </div>
      {targets.length === 0 ? (
        <p className="model-catalog-browser-note">{t("settings.catalogNoTarget")}</p>
      ) : null}
      <div className="model-catalog-browser-list" role="list">
        {loading && entries.length === 0 ? (
          <p className="model-catalog-browser-note">{t("settings.catalogLoading")}</p>
        ) : failed ? (
          <p className="model-catalog-browser-note">{t("settings.catalogBrowseFailed")}</p>
        ) : entries.length === 0 ? (
          <p className="model-catalog-browser-note">
            {t(query ? "settings.catalogNoMatches" : "settings.catalogEmpty")}
          </p>
        ) : (
          entries.map((entry) => {
            const key = `${entry.providerKey}:${entry.modelId}`;
            const prices = catalogPriceParts(entry, {
              input: t("settings.catalogPriceInput"),
              output: t("settings.catalogPriceOutput"),
              cacheRead: t("settings.catalogPriceCacheRead"),
            });
            const added = target ? providerHasModel(target, entry.modelId) : false;
            return (
              <div className="model-catalog-row" role="listitem" key={key}>
                <div className="model-catalog-row-main">
                  <span className="model-catalog-row-name">{entry.displayName}</span>
                  <span className="model-catalog-row-id">{entry.modelId}</span>
                  <span className="model-catalog-row-meta">
                    {entry.providerName}
                    {entry.limit.context
                      ? ` · ${t("settings.catalogContext", {
                          count: formatCompactTokenCount(entry.limit.context),
                        })}`
                      : ""}
                    {entry.status?.toLowerCase() === "deprecated"
                      ? ` · ${t("settings.catalogDeprecated")}`
                      : ""}
                  </span>
                </div>
                <span className="model-catalog-row-price">
                  {prices.length > 0
                    ? `${prices.join(" · ")} / 1M`
                    : t("settings.catalogPriceUnpublished")}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!target || added || addingKey !== null}
                  onClick={() => void addModel(entry)}
                >
                  <span className="model-config-btn-inner">
                    <IconPlus size={13} />
                    <span>
                      {added
                        ? t("settings.modelAlreadyAdded")
                        : addingKey === key
                          ? t("settings.catalogAdding")
                          : t("settings.catalogAdd")}
                    </span>
                  </span>
                </Button>
              </div>
            );
          })
        )}
      </div>
      {total > entries.length ? (
        <p className="model-catalog-browser-note">
          {t("settings.catalogShowing", { shown: entries.length, total })}
        </p>
      ) : null}
    </div>
  );
}
