import { useEffect, useId, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button, EmptyState, ErrorBanner, Input, Skeleton } from "../../components/ui";
import { CopyButton } from "../../components/ui/code-block";
import { keyFetch } from "./api";
import { MediaModelSelect, useMediaModels } from "./MediaModelSelect";

const FIELD = "w-full rounded-lg border border-input bg-surface px-3 py-2 text-[13px] text-fg focus:border-ring focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Text to speech and speech to text with the visitor's own API key. */
export function PortalAudio({ apiKey }: { apiKey: string }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Speech apiKey={apiKey} />
      <Transcribe apiKey={apiKey} />
    </div>
  );
}

function AudioPanel({ title, query, children }: { title: string; query: ReturnType<typeof useMediaModels>; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-paper">
      <h2 className="text-[13px] font-medium text-fg">{title}</h2>
      {query.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <ErrorBanner message="Couldn't load the models" action={<Button variant="secondary" size="sm" onClick={() => void query.refetch()}>Try again</Button>} />
      ) : !query.model ? (
        <EmptyState size="sm" title="No models for this key" hint="Ask your provider which models it can use" />
      ) : (
        children
      )}
    </section>
  );
}

function Speech({ apiKey }: { apiKey: string }) {
  const uid = useId();
  const query = useMediaModels(apiKey, "tts");
  const [input, setInput] = useState("");
  const [voice, setVoice] = useState("");
  const speak = useMutation({
    mutationFn: async () => {
      const resp = await keyFetch(apiKey, "/v1/audio/speech", { model: query.model!.id, input, ...(voice.trim() ? { voice: voice.trim() } : {}) });
      return URL.createObjectURL(await resp.blob());
    },
  });
  const url = speak.data;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return (
    <AudioPanel title="Text to speech" query={query}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim() && !speak.isPending) speak.mutate();
        }}
      >
        <MediaModelSelect models={query.data ?? []} value={query.model!} onChange={query.setPicked} unit="request" />
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-text`} className="block text-[12.5px] font-medium text-fg">Text</label>
          <textarea id={`${uid}-text`} rows={4} required value={input} onChange={(e) => setInput(e.target.value)} className={`${FIELD} resize-y`} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-voice`} className="block text-[12.5px] font-medium text-fg">Voice (optional)</label>
          <Input id={`${uid}-voice`} value={voice} onChange={(e) => setVoice(e.target.value)} placeholder="alloy" />
        </div>
        <Button type="submit" className="w-full" disabled={!input.trim() || speak.isPending}>
          {speak.isPending ? <><Loader2 className="animate-spin" aria-hidden="true" /> Generating…</> : "Generate speech"}
        </Button>
      </form>
      <div aria-live="polite" className="space-y-2">
        {speak.isError && <ErrorBanner message={speak.error.message} />}
        {url && (
          <>
            <audio controls src={url} className="w-full" />
            <a href={url} download="speech" className="text-[13px] font-medium text-link hover:underline">Download</a>
          </>
        )}
      </div>
    </AudioPanel>
  );
}

function Transcribe({ apiKey }: { apiKey: string }) {
  const uid = useId();
  const query = useMediaModels(apiKey, "stt");
  const [file, setFile] = useState<File | null>(null);
  const transcribe = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.set("model", query.model!.id);
      form.set("file", file!);
      return ((await (await keyFetch(apiKey, "/v1/audio/transcriptions", form)).json()).text ?? "") as string;
    },
  });

  return (
    <AudioPanel title="Speech to text" query={query}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (file && !transcribe.isPending) transcribe.mutate();
        }}
      >
        <MediaModelSelect models={query.data ?? []} value={query.model!} onChange={query.setPicked} unit="request" />
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-file`} className="block text-[12.5px] font-medium text-fg">Audio file</label>
          <input id={`${uid}-file`} type="file" accept="audio/*,video/mp4,video/webm" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={FIELD} />
        </div>
        <Button type="submit" className="w-full" disabled={!file || transcribe.isPending}>
          {transcribe.isPending ? <><Loader2 className="animate-spin" aria-hidden="true" /> Transcribing…</> : "Transcribe"}
        </Button>
      </form>
      <div aria-live="polite" className="space-y-2">
        {transcribe.isError && <ErrorBanner message={transcribe.error.message} />}
        {transcribe.isSuccess && (
          <div className="flex items-start gap-2 rounded-lg border border-line bg-subtle px-3 py-2.5">
            <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[13px] text-fg">{transcribe.data || "No speech found"}</p>
            {transcribe.data && <CopyButton value={transcribe.data} />}
          </div>
        )}
      </div>
    </AudioPanel>
  );
}
