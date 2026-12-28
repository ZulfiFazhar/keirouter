import { useQuery } from "@tanstack/react-query";
import { History, Plus } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button, EmptyState, ErrorBanner } from "@/components/ui";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import Composer from "@/features/playground/components/composer";
import ConversationList from "@/features/playground/components/conversation-list";
import ModelPicker from "@/features/playground/components/model-picker";
import OutputControl from "@/features/playground/components/output-control";
import SystemPrompt from "@/features/playground/components/system-prompt";
import ThinkingControl from "@/features/playground/components/thinking-control";
import { TEXT_OUTPUT } from "@/features/playground/output-format";
import { sendCheck } from "@/features/playground/send-check";
import type { PlaygroundModel } from "@/features/playground/types";
import { useAttachments } from "@/features/playground/use-attachments";
import { useChat } from "@/features/playground/use-chat";

const MessageList = lazy(() => import("@/features/playground/components/message-list"));
const NO_MODELS: PlaygroundModel[] = [];

async function fetchChatModels(apiKey: string): Promise<PlaygroundModel[]> {
  const resp = await fetch("/v1/playground/models", { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!resp.ok) throw new Error("Couldn't load the models");
  return (await resp.json()).models ?? [];
}

/** The dashboard's chat, run with the visitor's own API key. */
export function PortalChat({ apiKey, keyId }: { apiKey: string; keyId: string }) {
  // Chats are kept per key, so another key in this browser doesn't see them.
  const scope = `portal:${keyId}`;
  const modelsQ = useQuery({ queryKey: ["portal-chat-models", apiKey], queryFn: () => fetchChatModels(apiKey), staleTime: 60_000 });
  const models = modelsQ.data ?? NO_MODELS;
  const chat = useChat({ storageScope: scope, models, apiKey });
  const attachments = useAttachments(scope);
  const [historyOpen, setHistoryOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  const active = chat.active;
  const model = models.find((m) => m.id === active?.model);
  const vision = model?.vision ?? false;
  const lastMessage = active?.messages.at(-1);
  const { blocked, notice } = modelsQ.isLoading
    ? { blocked: null, notice: null }
    : sendCheck({
        model: model ?? null,
        gatewayReachable: true,
        sent: active?.messages ?? [],
        images: attachments.images,
        documents: attachments.documents,
        output: active?.output,
      });

  useEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTo({ top: el.scrollHeight });
  }, [lastMessage]);

  const history = (
    <ConversationList
      conversations={chat.conversations}
      activeId={active && chat.conversations.includes(active) ? active.id : null}
      onOpen={(id) => {
        chat.open(id);
        setHistoryOpen(false);
      }}
      onNew={() => {
        chat.newChat();
        setHistoryOpen(false);
      }}
      onDelete={chat.remove}
    />
  );

  return (
    <div className="flex h-[calc(100dvh-15rem)] min-h-[30rem] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-paper">
      <div className="@container flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
        <Button variant="quiet" size="icon" aria-label="Chats" onClick={() => setHistoryOpen(true)}>
          <History aria-hidden />
        </Button>
        <ModelPicker
          models={modelsQ.data}
          value={active?.model ?? ""}
          onChange={(m) => chat.configure({ model: m })}
          disabled={!chat.loaded || models.length === 0}
        />
        <ThinkingControl model={model} value={active?.effort ?? "medium"} onChange={(effort) => chat.configure({ effort })} />
        <OutputControl value={active?.output ?? TEXT_OUTPUT} onChange={(output) => chat.configure({ output })} />
        <div className="ml-auto flex items-center gap-1">
          <SystemPrompt value={active?.system ?? ""} onChange={(system) => chat.configure({ system })} />
          <Button variant="quiet" size="icon" aria-label="New chat" onClick={chat.newChat}>
            <Plus aria-hidden />
          </Button>
        </div>
      </div>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 120;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6">
          {modelsQ.isError ? (
            <ErrorBanner
              message="Couldn't load the models"
              action={<Button variant="secondary" size="sm" onClick={() => void modelsQ.refetch()}>Try again</Button>}
            />
          ) : !modelsQ.isLoading && models.length === 0 ? (
            <EmptyState variant="card" className="my-auto" title="No chat models for this key" hint="Ask your provider which models it can use" />
          ) : active && active.messages.length > 0 ? (
            <Suspense fallback={<p className="text-[13px] text-fg-muted">Loading chat…</p>}>
              <MessageList messages={active.messages} models={models} streaming={chat.streaming} onRegenerate={chat.regenerate} />
            </Suspense>
          ) : (
            <p className="my-auto text-center text-[13px] text-fg-muted">Pick a model and send a message to try it</p>
          )}
        </div>
      </div>

      <div className="shrink-0 px-4 pb-3 pt-2">
        <div className="mx-auto w-full max-w-3xl">
          {notice && <p className="mb-2 text-[13px] text-fg-muted">{notice}</p>}
          <Composer
            streaming={chat.streaming}
            disabled={!chat.loaded || (!modelsQ.isLoading && models.length === 0)}
            waiting={modelsQ.isLoading}
            attachments={attachments}
            vision={vision}
            visionHint={`${model?.name ?? "This model"} can't read images. Pick a model that can.`}
            blocked={blocked}
            onSend={(text) => {
              pinned.current = true;
              chat.send(text, attachments.images, attachments.documents);
              attachments.clear();
            }}
            onStop={chat.stop}
          />
          <p id="playground-hint" className="mt-2 text-[12px] text-fg-muted">
            Counts toward this key's usage. Chats are saved in this browser only.
          </p>
        </div>
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="flex w-80 flex-col gap-4 p-4" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Chats</SheetTitle>
          <SheetDescription className="sr-only">Chats saved in this browser</SheetDescription>
          {history}
        </SheetContent>
      </Sheet>
    </div>
  );
}
