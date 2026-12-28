import { useId, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button, EmptyState, ErrorBanner, Select, Skeleton } from "../../components/ui";
import { imageSrc, type GeneratedImage } from "./images";

type ImageModel = { id: string; name?: string; price_per_request_usd?: number };

async function request<T>(apiKey: string, path: string, body?: unknown): Promise<T> {
  const resp = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error?.message || "The request didn't go through");
  return data as T;
}

/** Image generation with the visitor's own API key. */
export function PortalImages({ apiKey }: { apiKey: string }) {
  const uid = useId();
  const models = useQuery({
    queryKey: ["portal-image-models", apiKey],
    queryFn: async () => (await request<{ data: ImageModel[] }>(apiKey, "/v1/models/image")).data,
    staleTime: 60_000,
  });
  const [picked, setPicked] = useState("");
  const [prompt, setPrompt] = useState("");
  const [count, setCount] = useState(1);
  const model = models.data?.find((m) => m.id === picked) ?? models.data?.[0];
  const generate = useMutation({
    mutationFn: () => request<{ data: GeneratedImage[] }>(apiKey, "/v1/images/generations", { model: model!.id, prompt, n: count }),
  });

  if (models.isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (models.isError) {
    return <ErrorBanner message="Couldn't load the image models" action={<Button variant="secondary" size="sm" onClick={() => void models.refetch()}>Try again</Button>} />;
  }
  if (!model) return <EmptyState variant="card" title="No image models for this key" hint="Ask your provider which models it can use" />;

  const price = model.price_per_request_usd;
  const images = (generate.data?.data ?? []).map(imageSrc).filter((src): src is string => src !== null);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
      <form
        className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-paper"
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim() && !generate.isPending) generate.mutate();
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-model`} className="block text-[12.5px] font-medium text-fg">Model</label>
          <Select id={`${uid}-model`} value={model.id} onChange={(e) => setPicked(e.target.value)} className="h-9">
            {models.data!.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
          </Select>
          {!!price && <p className="text-[12px] text-fg-muted">${price} per image</p>}
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-prompt`} className="block text-[12.5px] font-medium text-fg">Prompt</label>
          <textarea
            id={`${uid}-prompt`}
            rows={5}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full resize-y rounded-lg border border-input bg-surface px-3 py-2 text-[13px] text-fg focus:border-ring focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-count`} className="block text-[12.5px] font-medium text-fg">Images</label>
          <Select id={`${uid}-count`} value={count} onChange={(e) => setCount(Number(e.target.value))} className="h-9">
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
        </div>
        <Button type="submit" className="w-full" disabled={!prompt.trim() || generate.isPending}>
          {generate.isPending ? <><Loader2 className="animate-spin" aria-hidden="true" /> Generating…</> : "Generate"}
        </Button>
      </form>

      <div aria-live="polite" aria-busy={generate.isPending} className="space-y-3">
        {generate.isError && <ErrorBanner message={generate.error.message} />}
        {generate.isPending && <Skeleton className="aspect-square w-full max-w-md rounded-2xl" />}
        {!generate.isPending && images.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {images.map((src, i) => (
              <li key={src.slice(-64) + i} className="overflow-hidden rounded-2xl border border-line bg-surface">
                <img src={src} alt={`Generated result ${i + 1}`} className="w-full" />
                <a href={src} download={`image-${i + 1}.png`} target="_blank" rel="noreferrer" className="block px-4 py-2.5 text-[13px] font-medium text-link hover:underline">
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
        {!generate.isPending && !generate.isError && images.length === 0 && (
          <p className="py-10 text-center text-[13px] text-fg-muted">
            {generate.isSuccess ? "The provider returned no image" : "Results appear here. They aren't saved, so download what you want to keep"}
          </p>
        )}
      </div>
    </div>
  );
}
