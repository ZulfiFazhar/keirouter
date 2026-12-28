// The System One question editor, shared by the dashboard and the key portal.
import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import type { QuestionRow, QuestionType } from "../lib/systemone";
import { Button, Input, Select } from "./ui";

export const textareaClass =
  "w-full rounded-lg border border-input bg-surface px-3 py-2 text-[13px] leading-5 text-fg placeholder:text-fg-faint transition-colors hover:border-fg-faint focus:border-ring focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-[12.5px] font-medium text-fg">{label}</span>
      {children}
    </label>
  );
}

export const SAMPLE_QUESTIONS = JSON.stringify(
  {
    billing: { type: "noul", instructions: "Is this message about billing?" },
    tone: { type: "choice", instructions: "What is the tone of this message?", criteria: { angry: "Upset or hostile", calm: "Neutral or polite" } },
    urgency: { type: "score", instructions: "How urgent is this message?", criteria: ["Can wait", "Needs attention this week", "Needs attention today"] },
  },
  null,
  2,
);

/** A state written as JSON is sent as JSON, anything else as text. */
export function parseState(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? value : text;
  } catch {
    return text;
  }
}

export function QuestionFields({ rows, onChange }: { rows: QuestionRow[]; onChange: (rows: QuestionRow[]) => void }) {
  const update = (index: number, patch: Partial<QuestionRow>) => onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <fieldset key={i} className="space-y-3 rounded-xl border border-line p-3">
          <legend className="sr-only">Question {i + 1}</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-2">
            <Field label="Name">
              <Input value={row.id} onChange={(e) => update(i, { id: e.target.value })} placeholder="billing" className="font-mono" />
            </Field>
            <Field label="Type">
              <Select value={row.type} onChange={(e) => update(i, { type: e.target.value as QuestionType })}>
                <option value="noul">Yes / no (noul)</option>
                <option value="choice">Choice</option>
                <option value="score">Score</option>
              </Select>
            </Field>
            <Button variant="ghost" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={`Remove question ${i + 1}`} title="Remove question" className="min-w-9 px-2">
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
          <Field label="Instructions">
            <Input value={row.instructions} onChange={(e) => update(i, { instructions: e.target.value })} placeholder="What should the model decide?" />
          </Field>
          {row.type !== "noul" && (
            <Field label={row.type === "choice" ? "Options (one per line, name: description)" : "Levels (one per line, lowest first)"}>
              <textarea value={row.criteria} onChange={(e) => update(i, { criteria: e.target.value })} rows={3} className={textareaClass} />
            </Field>
          )}
        </fieldset>
      ))}
      <Button variant="ghost" onClick={() => onChange([...rows, { id: `question_${rows.length + 1}`, type: "noul", instructions: "", criteria: "" }])}>
        Add question
      </Button>
    </div>
  );
}
