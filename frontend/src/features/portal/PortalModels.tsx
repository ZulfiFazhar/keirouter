import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ProviderLogo } from "../../components/ProviderLogo";
import { CopyButton } from "../../components/ui/code-block";
import { Button, EmptyState, Input, Select } from "../../components/ui";
import { MODEL_KINDS, fetchPortalModels, groupModels, pageGroups, providerOf } from "./models";

const PAGE_SIZE = 20;
const providerLabel = (provider: string) => (provider === "combo" ? "Chains" : provider);

export function PortalModels({ apiKey }: { apiKey: string }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [provider, setProvider] = useState("");
  const [wanted, setWanted] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal-models", apiKey],
    queryFn: () => fetchPortalModels(apiKey),
    staleTime: 60_000,
  });
  const groups = useMemo(() => groupModels(data ?? [], query, kind, provider), [data, query, kind, provider]);
  const { page, pages, total, groups: shown } = pageGroups(groups, wanted, PAGE_SIZE);
  const providers = useMemo(() => [...new Set((data ?? []).map(providerOf))].sort(), [data]);
  // Changing a filter starts again from the first page.
  const filter = (set: (value: string) => void) => (value: string) => {
    set(value);
    setWanted(1);
  };
  const kinds = useMemo(() => Object.keys(MODEL_KINDS).filter((k) => data?.some((m) => m.kind === k)), [data]);

  if (isLoading) return <p className="text-[13px] text-fg-muted">Loading models…</p>;
  if (isError) {
    return (
      <div className="flex items-center gap-3" role="alert">
        <p className="text-[13px] text-bad">Couldn't load the model list</p>
        <Button variant="ghost" onClick={() => refetch()}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="search"
          aria-label="Search models"
          placeholder="Search models"
          value={query}
          onChange={(e) => filter(setQuery)(e.target.value)}
          className="sm:max-w-xs"
        />
        <Select aria-label="Provider" value={provider} onChange={(e) => filter(setProvider)(e.target.value)} className="h-9 sm:w-48">
          <option value="">All providers</option>
          {providers.map((p) => <option key={p} value={p}>{providerLabel(p).replace(/^./, (c) => c.toUpperCase())}</option>)}
        </Select>
        <Select aria-label="Model type" value={kind} onChange={(e) => filter(setKind)(e.target.value)} className="h-9 sm:w-48">
          <option value="">All types</option>
          {kinds.map((k) => <option key={k} value={k}>{MODEL_KINDS[k]}</option>)}
        </Select>
      </div>

      {groups.length === 0 && (
        <EmptyState
          title={data?.length ? "No models match" : "No models available"}
          hint={data?.length ? "Try another name, provider or type" : "Ask your provider which models this key can use"}
          size="sm"
          className="justify-center"
        />
      )}

      {shown.map(({ provider, total, models }) => (
        <section key={provider} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-paper">
          <h2 className="flex items-center gap-2.5 border-b border-line px-4 py-3 text-[13px] font-medium text-fg">
            {provider !== "combo" && <ProviderLogo icon={`/providers/${provider}.png`} name={provider} />}
            <span className="capitalize">{providerLabel(provider)}</span>
            <span className="rounded-md bg-subtle px-1.5 text-[11.5px] tabular-nums text-fg-muted">{total}</span>
          </h2>
          <ul className="divide-y divide-line">
            {models.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-fg">{m.name || m.id}</p>
                  <p className="break-all font-mono text-[11.5px] text-fg-muted">{m.id}</p>
                </div>
                <span className="shrink-0 text-[12px] text-fg-muted">{MODEL_KINDS[m.kind ?? "llm"] ?? m.kind}</span>
                <CopyButton value={m.id} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {pages > 1 && (
        <nav aria-label="Model pages" className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12.5px] tabular-nums text-fg-muted" aria-live="polite">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total} models
          </p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setWanted(page - 1)}>Previous</Button>
            <span className="text-[12.5px] tabular-nums text-fg-muted">Page {page} of {pages}</span>
            <Button variant="secondary" size="sm" disabled={page === pages} onClick={() => setWanted(page + 1)}>Next</Button>
          </div>
        </nav>
      )}
    </div>
  );
}
