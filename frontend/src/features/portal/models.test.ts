import { describe, expect, it } from "vitest";
import { groupModels, mergeModels, pageGroups, pageItems, type PortalModel } from "./models";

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

describe("provider filter", () => {
  it("keeps one provider, chains counting as their own", () => {
    expect(groupModels([chat, chain, image], "", "", "combo")).toEqual([{ provider: "combo", models: [chain] }]);
  });
});

describe("pageGroups", () => {
  const groups = groupModels([chat, chain, image], "", "", "");

  it("cuts pages across providers and keeps each provider's total", () => {
    expect(pageGroups(groups, 1, 2)).toEqual({
      page: 1,
      pages: 2,
      total: 3,
      groups: [
        { provider: "combo", total: 1, models: [chain] },
        { provider: "openai", total: 2, models: [chat] },
      ],
    });
    expect(pageGroups(groups, 2, 2).groups).toEqual([{ provider: "openai", total: 2, models: [image] }]);
  });

  it("stays in range when the list shrinks", () => {
    expect(pageGroups(groups, 9, 2).page).toBe(2);
    expect(pageGroups([], 3, 2)).toEqual({ page: 1, pages: 1, total: 0, groups: [] });
  });
});

describe("pageItems", () => {
  it("lists every page when there are few", () => {
    expect(pageItems(1, 3)).toEqual([1, 2, 3]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps seven slots so the buttons don't move while paging", () => {
    expect(pageItems(1, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
    expect(pageItems(6, 12)).toEqual([1, "gap", 5, 6, 7, "gap", 12]);
    expect(pageItems(12, 12)).toEqual([1, "gap", 8, 9, 10, 11, 12]);
  });
});
