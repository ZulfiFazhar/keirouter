import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { QuestionFields, SAMPLE_QUESTIONS, parseState, textareaClass } from "../../components/SystemOneFields";
import { CodeBlock } from "../../components/ui/code-block";
import { Button, EmptyState, ErrorBanner, Skeleton } from "../../components/ui";
import { questionsToRows, rowsToQuestions, type QuestionRow } from "../../lib/systemone";
import { keyFetch } from "./api";
import { MediaModelSelect, useMediaModels } from "./MediaModelSelect";

/** System One decisions with the visitor's own API key. */
export function PortalSystemOne({ apiKey }: { apiKey: string }) {
  const uid = useId();
  const models = useMediaModels(apiKey, "system_one");
  const [text, setText] = useState("I was charged twice this month. Please refund the extra charge.");
  const [rows, setRows] = useState<QuestionRow[]>(() => questionsToRows(JSON.parse(SAMPLE_QUESTIONS))!);
  const run = useMutation({
    mutationFn: async () => {
      const body = { model: models.model!.id, state: parseState(text), questions: rowsToQuestions(rows) };
      return (await (await keyFetch(apiKey, "/v1/systemone", body)).json()) as unknown;
    },
  });

  if (models.isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (models.isError) {
    return <ErrorBanner message="Couldn't load the System One models" action={<Button variant="secondary" size="sm" onClick={() => void models.refetch()}>Try again</Button>} />;
  }
  if (!models.model) return <EmptyState variant="card" title="No System One models for this key" hint="Ask your provider which models it can use" />;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <form
        className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-paper"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && rows.length && !run.isPending) run.mutate();
        }}
      >
        <MediaModelSelect models={models.data ?? []} value={models.model} onChange={models.setPicked} unit="request" />
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-state`} className="block text-[12.5px] font-medium text-fg">State (text or JSON)</label>
          <textarea id={`${uid}-state`} rows={4} required value={text} onChange={(e) => setText(e.target.value)} className={textareaClass} />
        </div>
        <div className="space-y-2">
          <p className="text-[12.5px] font-medium text-fg">Questions</p>
          <QuestionFields rows={rows} onChange={setRows} />
        </div>
        <Button type="submit" className="w-full" disabled={!text.trim() || !rows.length || run.isPending}>
          {run.isPending ? <><Loader2 className="animate-spin" aria-hidden="true" /> Running…</> : "Run"}
        </Button>
      </form>

      <div aria-live="polite" aria-busy={run.isPending} className="space-y-3">
        {run.isError && <ErrorBanner message={run.error.message} />}
        {run.isSuccess ? (
          <CodeBlock title="Answers" language="json" code={JSON.stringify(run.data, null, 2)} />
        ) : (
          !run.isError && <p className="py-10 text-center text-[13px] text-fg-muted">Typed answers and probabilities appear here as JSON</p>
        )}
      </div>
    </div>
  );
}
