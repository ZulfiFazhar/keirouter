import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CodeBlock } from "../../components/ui/code-block";
import { Button, ErrorBanner, Select, Skeleton, Toggle } from "../../components/ui";
import { keyFetch } from "./api";
import { ENDPOINTS, curlExample, fillKey } from "./docs";
import { fetchPortalModels } from "./models";

type Tool = { id: string; name: string; instructions: string; snippet: string };
type Guide = { base_url: string; key_placeholder: string; tools: Tool[] };

/** Endpoints and CLI setup for this router, ready to copy. */
export function PortalDocs({ apiKey }: { apiKey: string }) {
  const [toolId, setToolId] = useState("");
  const [modelId, setModelId] = useState("");
  // Off by default so the key doesn't show up in screen shares.
  const [showKey, setShowKey] = useState(false);
  const models = useQuery({ queryKey: ["portal-models", apiKey], queryFn: () => fetchPortalModels(apiKey), staleTime: 60_000 });
  const chatModels = (models.data ?? []).filter((m) => m.kind === "llm");
  const model = chatModels.find((m) => m.id === modelId)?.id ?? chatModels[0]?.id ?? "";
  const guide = useQuery({
    queryKey: ["portal-docs", apiKey, model],
    enabled: !models.isLoading,
    queryFn: async () => (await (await keyFetch(apiKey, `/v1/cli-tools?${new URLSearchParams({ model })}`)).json()) as Guide,
    placeholderData: (previous) => previous,
  });

  if (guide.isError) {
    return <ErrorBanner message="Couldn't load the docs" action={<Button variant="secondary" size="sm" onClick={() => void guide.refetch()}>Try again</Button>} />;
  }
  if (!guide.data) return <Skeleton className="h-64 w-full rounded-2xl" />;

  const { base_url: baseUrl, key_placeholder: placeholder, tools } = guide.data;
  const key = showKey ? apiKey : placeholder;
  const tool = tools.find((t) => t.id === toolId) ?? tools[0];

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-paper">
        <h2 className="text-[13px] font-medium text-fg">Connection</h2>
        <CodeBlock title="Base URL" code={baseUrl} />
        <label className="flex items-center gap-2 text-[12.5px] text-fg">
          <Toggle checked={showKey} onChange={setShowKey} label="Fill in my API key in the examples" />
          Fill in my API key in the examples
        </label>
      </section>

      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-paper">
        <h2 className="text-[13px] font-medium text-fg">CLI tools</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select aria-label="Tool" value={tool?.id ?? ""} onChange={(e) => setToolId(e.target.value)} className="h-9 sm:w-56">
            {tools.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Select aria-label="Model" value={model} onChange={(e) => setModelId(e.target.value)} className="h-9 sm:w-80">
            {chatModels.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
          </Select>
        </div>
        {tool && (
          <>
            <p className="text-[12.5px] text-fg-muted">{tool.instructions}</p>
            <CodeBlock title={tool.name} code={fillKey(tool.snippet, placeholder, showKey ? apiKey : "")} />
          </>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface shadow-paper">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-[13px] font-medium text-fg">Endpoints</h2>
          <p className="mt-0.5 text-[12px] text-fg-muted">Replace MODEL_ID with a model from the Models tab</p>
        </div>
        <ul className="divide-y divide-line">
          {ENDPOINTS.map((e) => (
            <li key={e.path}>
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="w-10 text-[11.5px] font-medium text-fg-muted">{e.method}</span>
                  <span className="font-mono text-[12.5px] text-fg">{e.path}</span>
                  <span className="text-[12.5px] text-fg-muted">{e.title}</span>
                </summary>
                <div className="px-4 pb-3">
                  <CodeBlock code={curlExample(e, baseUrl, key)} language="bash" />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
