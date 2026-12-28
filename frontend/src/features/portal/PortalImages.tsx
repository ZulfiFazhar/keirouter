import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button, EmptyState, ErrorBanner, Select, Skeleton } from "../../components/ui";
import { keyFetch } from "./api";
import { imageSrc, type GeneratedImage } from "./images";
import { MediaModelSelect, useMediaModels } from "./MediaModelSelect";

/** Image generation with the visitor's own API key. */
export function PortalImages({ apiKey }: { apiKey: string }) {
  const uid = useId();
  const models = useMediaModels(apiKey, "image");
  const [prompt, setPrompt] = useState("");
  const [count, setCount] = useState(1);
  const model = models.model;
  const generate = useMutation({
    mutationFn: async () => {
      const resp = await keyFetch(apiKey, "/v1/images/generations", { model: model!.id, prompt, n: count });
      return (await resp.json()) as { data: GeneratedImage[] };
    },
  });

  if (models.isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (models.isError) {
    return <ErrorBanner message="Couldn't load the image models" action={<Button variant="secondary" size="sm" onClick={() => void models.refetch()}>Try again</Button>} />;
  }
  if (!model) return <EmptyState variant="card" title="No image models for this key" hint="Ask your provider which models it can use" />;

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
        <MediaModelSelect models={models.data ?? []} value={model} onChange={models.setPicked} unit="image" />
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
