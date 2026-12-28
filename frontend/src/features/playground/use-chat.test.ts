import { describe, expect, it } from "vitest";
import { TEXT_OUTPUT } from "./output-format";
import type { Conversation, PlaygroundModel } from "./types";
import { failureMessage, withListedModel } from "./use-chat";

const draft = (model: string): Conversation => ({
  id: "c1",
  title: "New chat",
  model,
  effort: "medium",
  system: "",
  output: TEXT_OUTPUT,
  messages: [],
  updatedAt: 0,
});

const model = (id: string) => ({ id }) as PlaygroundModel;

describe("withListedModel", () => {
  it("gives a chat made before the list arrived the fallback model", () => {
    const before = draft("");

    expect(withListedModel(before, [model("openai/gpt-x"), model("anthropic/claude-x")], "anthropic/claude-x")).toEqual(
      { ...before, model: "anthropic/claude-x" },
    );
  });

  it("keeps the same object while the list is still empty, so state does not change", () => {
    const before = draft("");

    expect(withListedModel(before, [], "")).toBe(before);
  });

  it("keeps a model that is listed", () => {
    const chosen = draft("openai/gpt-x");

    expect(withListedModel(chosen, [model("openai/gpt-x"), model("meta/llama-x")], "meta/llama-x")).toBe(chosen);
  });

  it("replaces a model that left the list", () => {
    expect(withListedModel(draft("old/model"), [model("meta/llama-x")], "meta/llama-x")?.model).toBe("meta/llama-x");
  });

  it("leaves an open saved chat alone (no draft)", () => {
    expect(withListedModel(null, [model("meta/llama-x")], "meta/llama-x")).toBeNull();
  });
});

describe("failureMessage for the key portal", () => {
  const reply = (status: number, message?: string) =>
    new Response(JSON.stringify(message ? { error: { message } } : {}), { status });

  it("does not send a customer to the dashboard", async () => {
    expect((await failureMessage(reply(401), "portal")).message).toBe("This API key no longer works. Sign in again with a valid key.");
    expect((await failureMessage(reply(403, "access denied: nope"), "portal")).message).toBe("Access denied: nope.");
  });

  it("shows a budget block as such, not as a rate limit", async () => {
    expect((await failureMessage(reply(429, "request blocked by budget policy"), "portal")).message).toBe(
      "Request blocked by budget policy.",
    );
  });

  it("keeps the dashboard wording, except for access errors", async () => {
    expect((await failureMessage(reply(403, "pii"), "dashboard")).message).toMatch(/Guardrails page/);
    expect((await failureMessage(reply(403, "access denied: nope"), "dashboard")).message).toBe("Access denied: nope.");
  });
});
