import { useId, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button, EmptyState, ErrorBanner, Skeleton } from "../../components/ui";
import { keyFetch } from "./api";
import { MediaModelSelect, useMediaModels } from "./MediaModelSelect";
import { readVideo } from "./video";

type Job = { id: string; account: string; model: string };

// The job is stored so a reload doesn't lose a video that was already paid for.
function loadJob(key: string): Job | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** Video generation with the visitor's own API key. */
export function PortalVideo({ apiKey, keyId }: { apiKey: string; keyId: string }) {
  const uid = useId();
  const storageKey = `keirouter.portal.video:${keyId}`;
  const models = useMediaModels(apiKey, "video");
  const [prompt, setPrompt] = useState("");
  const [job, setJob] = useState<Job | null>(() => loadJob(storageKey));

  const submit = useMutation({
    mutationFn: async () => {
      const resp = await keyFetch(apiKey, "/v1/videos/generations", { model: models.model!.id, prompt });
      const { id } = readVideo(await resp.json());
      if (!id) throw new Error("The provider didn't return a job id");
      return { id, account: resp.headers.get("X-KeiRouter-Account") ?? "", model: models.model!.id };
    },
    onSuccess: (next) => {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setJob(next);
    },
  });

  const status = useQuery({
    queryKey: ["portal-video", job?.id, apiKey],
    enabled: !!job,
    queryFn: async () => {
      const query = new URLSearchParams({ model: job!.model, account_id: job!.account });
      return readVideo(await (await keyFetch(apiKey, `/v1/videos/${encodeURIComponent(job!.id)}?${query}`)).json());
    },
    // Keep asking through passing errors; stop only on a final state.
    refetchInterval: (q) => (q.state.data && q.state.data.state !== "pending" ? false : 8000),
  });

  if (models.isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (models.isError) {
    return <ErrorBanner message="Couldn't load the video models" action={<Button variant="secondary" size="sm" onClick={() => void models.refetch()}>Try again</Button>} />;
  }
  if (!models.model) return <EmptyState variant="card" title="No video models for this key" hint="Ask your provider which models it can use" />;

  const video = job ? status.data : undefined;
  const running = submit.isPending || (!!job && (video?.state ?? "pending") === "pending");

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
      <form
        className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-paper"
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim() && !running) submit.mutate();
        }}
      >
        <MediaModelSelect models={models.data ?? []} value={models.model} onChange={models.setPicked} unit="video" />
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
        <Button type="submit" className="w-full" disabled={!prompt.trim() || running}>
          {running ? <><Loader2 className="animate-spin" aria-hidden="true" /> Generating…</> : "Generate"}
        </Button>
        {running && !!job && (
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => {
              localStorage.removeItem(storageKey);
              setJob(null);
            }}
          >
            Stop waiting
          </Button>
        )}
      </form>

      <div aria-live="polite" className="space-y-3">
        {submit.isError && <ErrorBanner message={submit.error.message} />}
        {!!job && status.isError && <ErrorBanner message={`${status.error.message}. Still checking`} />}
        {video?.state === "failed" && <ErrorBanner message="The provider couldn't make this video" />}
        {video?.urls.map((url) => (
          <div key={url} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <video controls src={url} className="w-full" />
            <a href={url} target="_blank" rel="noreferrer" className="block px-4 py-2.5 text-[13px] font-medium text-link hover:underline">
              Open or download
            </a>
          </div>
        ))}
        {!video?.urls.length && !submit.isError && video?.state !== "failed" && (
          <p className="py-10 text-center text-[13px] text-fg-muted">
            {running ? "This can take a few minutes. You can leave this tab and come back" : "Your video appears here. Download it, because providers remove it after a while"}
          </p>
        )}
      </div>
    </div>
  );
}
