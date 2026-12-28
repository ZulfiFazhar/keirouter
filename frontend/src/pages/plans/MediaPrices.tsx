import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type MediaPrice } from "../../lib/api";
import { MODEL_KINDS } from "../../features/portal/models";
import { useToast } from "../../components/Toast";
import { Button, EmptyState, ErrorBanner, Input, Skeleton } from "../../components/ui";

/** Per-request prices for media models, which have no per-token price. */
export function MediaPrices() {
  const [query, setQuery] = useState("");
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["media-prices"], queryFn: () => api.listMediaPrices() });

  if (isLoading) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (isError) {
    return <ErrorBanner message="Couldn't load media prices" action={<Button variant="secondary" size="sm" onClick={() => void refetch()}>Try again</Button>} />;
  }
  const models = data?.models ?? [];
  if (models.length === 0) {
    return <EmptyState variant="card" title="No media models connected" hint="Connect a provider with image, video, audio or search models" />;
  }
  const needle = query.trim().toLowerCase();
  const shown = models.filter((m) => `${m.id} ${m.name}`.toLowerCase().includes(needle));
  const unpriced = models.filter((m) => m.price_usd === 0).length;

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-fg-muted">
        USD charged to a key's budget for each successful request, per image for image models.
        {unpriced > 0 && ` ${unpriced} model${unpriced === 1 ? " has" : "s have"} no price and cost nothing.`}
      </p>
      <Input type="search" aria-label="Search models" placeholder="Search models" value={query} onChange={(e) => setQuery(e.target.value)} className="sm:max-w-xs" />
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-paper">
        {shown.map((m) => <PriceRow key={m.id} model={m} />)}
        {shown.length === 0 && <li className="px-4 py-6 text-center text-[13px] text-fg-muted">No models match</li>}
      </ul>
    </div>
  );
}

function PriceRow({ model }: { model: MediaPrice }) {
  const saved = model.price_usd ? String(model.price_usd) : "";
  const [value, setValue] = useState(saved);
  const qc = useQueryClient();
  const toast = useToast();
  const save = useMutation({
    mutationFn: (price: number) => api.setMediaPrice(model.id, price),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["media-prices"] });
      toast.success("Price saved", model.id);
    },
    onError: (e: Error) => toast.error("Couldn't save the price", e.message),
  });
  const price = Number(value || 0);
  const invalid = !Number.isFinite(price) || price < 0 || price > 1000;

  return (
    <li>
      <form
        className="flex flex-wrap items-center gap-3 px-4 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) save.mutate(price);
        }}
      >
        <div className="min-w-0 flex-1 basis-56">
          <p className="truncate text-[13px] text-fg">{model.name || model.id}</p>
          <p className="break-all font-mono text-[11.5px] text-fg-muted">{model.id}</p>
        </div>
        <span className="w-28 text-[12px] text-fg-muted">{MODEL_KINDS[model.kind] ?? model.kind}</span>
        <div className="w-28">
          <Input
            inputMode="decimal"
            aria-label={`Price in USD for ${model.id}`}
            aria-invalid={invalid}
            placeholder="Free"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="text-right tabular-nums"
          />
        </div>
        <Button type="submit" variant="secondary" size="sm" disabled={invalid || value === saved || save.isPending}>
          Save
        </Button>
      </form>
    </li>
  );
}
