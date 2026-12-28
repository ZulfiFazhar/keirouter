import { describe, expect, it } from "vitest";
import { groupModels, mergeModels, type PortalModel } from "./models";

const chat: PortalModel = { id: "openai/gpt-4o", owned_by: "openai", provider: "openai", kind: "llm", name: "GPT-4o" };
const image: PortalModel = { id: "openai/gpt-image-1", owned_by: "openai", provider: "openai", kind: "image" };
const chain: PortalModel = { id: "fast", owned_by: "combo", kind: "llm", name: "fast" };

describe("mergeModels", () => {
  it("keeps one entry per model id across listings", () => {
    expect(mergeModels([[chat, image], [image]])).toEqual([chat, image]);
  });
});

describe("groupModels", () => {
  it("groups by provider with chains first", () => {
    expect(groupModels([chat, chain, image], "", "")).toEqual([
      { provider: "combo", models: [chain] },
      { provider: "openai", models: [chat, image] },
    ]);
  });

  it("filters by type", () => {
    expect(groupModels([chat, chain, image], "", "image")).toEqual([{ provider: "openai", models: [image] }]);
  });

  it("searches id and name, ignoring case", () => {
    expect(groupModels([chat, image], "GPT-4O", "")).toEqual([{ provider: "openai", models: [chat] }]);
  });
});
