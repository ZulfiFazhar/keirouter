import { useId, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button, EmptyState, ErrorBanner, Input, Skeleton } from "../../components/ui";
import { CopyButton } from "../../components/ui/code-block";
import { keyFetch } from "./api";
import { MediaModelSelect, useMediaModels } from "./MediaModelSelect";
import { isWebUrl } from "./video";

type SearchResult = { title: string; url: string; snippet?: string };

/** Web search and page extraction with the visitor's own API key. */
export function PortalWeb({ apiKey }: { apiKey: string }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Search apiKey={apiKey} />
      <Fetch apiKey={apiKey} />
    </div>
  );
}

function Tool({ title, label, type, action, query, pending, onRun, children }: {
  title: string;
  label: string;
  type: "text" | "url";
  action: string;
  query: ReturnType<typeof useMediaModels>;
  pending: boolean;
  onRun: (value: string) => void;
  children: ReactNode;
}) {
  const uid = useId();
  const [value, setValue] = useState("");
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
        <>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim() && !pending) onRun(value.trim());
            }}
          >
            <MediaModelSelect models={query.data ?? []} value={query.model} onChange={query.setPicked} unit="request" />
            <div className="space-y-1.5">
              <label htmlFor={uid} className="block text-[12.5px] font-medium text-fg">{label}</label>
              <Input id={uid} type={type} required value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={!value.trim() || pending}>
              {pending ? <><Loader2 className="animate-spin" aria-hidden="true" /> Working…</> : action}
            </Button>
          </form>
          <div aria-live="polite" className="space-y-3">{children}</div>
        </>
      )}
    </section>
  );
}

function Search({ apiKey }: { apiKey: string }) {
  const query = useMediaModels(apiKey, "search");
  const search = useMutation({
    mutationFn: async (text: string) =>
      ((await (await keyFetch(apiKey, "/v1/search", { model: query.model!.id, query: text })).json()).results ?? []) as SearchResult[],
  });
  return (
    <Tool title="Web search" label="Search for" type="text" action="Search" query={query} pending={search.isPending} onRun={search.mutate}>
      {search.isError && <ErrorBanner message={search.error.message} />}
      {search.data?.length === 0 && <p className="text-[13px] text-fg-muted">No results</p>}
      {!!search.data?.length && (
        <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          {search.data.map((r, i) => (
            <li key={r.url + i} className="px-3 py-2.5">
              {isWebUrl(r.url) ? (
                <a href={r.url} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-link hover:underline">{r.title || r.url}</a>
              ) : (
                <span className="text-[13px] font-medium text-fg">{r.title}</span>
              )}
              <p className="break-all text-[11.5px] text-fg-muted">{r.url}</p>
              {r.snippet && <p className="mt-1 text-[12.5px] text-fg">{r.snippet}</p>}
            </li>
          ))}
        </ul>
      )}
    </Tool>
  );
}

function Fetch({ apiKey }: { apiKey: string }) {
  const query = useMediaModels(apiKey, "fetch");
  const fetchPage = useMutation({
    mutationFn: async (url: string) =>
      ((await (await keyFetch(apiKey, "/v1/web/fetch", { model: query.model!.id, url })).json()).content ?? "") as string,
  });
  return (
    <Tool title="Web fetch" label="Page address" type="url" action="Fetch page" query={query} pending={fetchPage.isPending} onRun={fetchPage.mutate}>
      {fetchPage.isError && <ErrorBanner message={fetchPage.error.message} />}
      {fetchPage.isSuccess && (
        <div className="space-y-2">
          {fetchPage.data && <CopyButton value={fetchPage.data} showLabel />}
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-subtle px-3 py-2.5 text-[12.5px] text-fg">
            {fetchPage.data || "The page had no readable text"}
          </pre>
        </div>
      )}
    </Tool>
  );
}
