export type PortalModel = {
  id: string;
  owned_by: string;
  provider?: string;
  kind?: string;
  name?: string;
};

export const MODEL_KINDS: Record<string, string> = {
  llm: "Chat",
  embedding: "Embeddings",
  image: "Image",
  image_to_text: "Image to text",
  video: "Video",
  tts: "Text to speech",
  stt: "Speech to text",
  search: "Web search",
  fetch: "Web fetch",
  system_one: "System One",
};

export function mergeModels(listings: PortalModel[][]): PortalModel[] {
  const byId = new Map<string, PortalModel>();
  for (const model of listings.flat()) {
    if (!byId.has(model.id)) byId.set(model.id, model);
  }
  return [...byId.values()];
}

export const providerOf = (model: PortalModel) => model.provider || model.owned_by;

/** One page of the grouped list; each group keeps its full model count. */
export function pageGroups(groups: { provider: string; models: PortalModel[] }[], wanted: number, size: number) {
  const total = groups.reduce((n, g) => n + g.models.length, 0);
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, wanted), pages);
  let skip = (page - 1) * size;
  let room = size;
  const out: { provider: string; total: number; models: PortalModel[] }[] = [];
  for (const { provider, models } of groups) {
    const slice = models.slice(skip, skip + room);
    skip = Math.max(0, skip - models.length);
    room -= slice.length;
    if (slice.length) out.push({ provider, total: models.length, models: slice });
  }
  return { page, pages, total, groups: out };
}

/** Page buttons to show: first, last and the neighbours of the current one. */
export function pageItems(page: number, pages: number): (number | "gap")[] {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (pages <= 7) return range(1, pages);
  if (page <= 4) return [...range(1, 5), "gap", pages];
  if (page >= pages - 3) return [1, "gap", ...range(pages - 4, pages)];
  return [1, "gap", ...range(page - 1, page + 1), "gap", pages];
}

/** Groups matching models by provider; chains ("combo") come first. */
export function groupModels(models: PortalModel[], query: string, kind: string, only = "") {
  const needle = query.trim().toLowerCase();
  const groups = new Map<string, PortalModel[]>();
  for (const model of models) {
    if (kind && model.kind !== kind) continue;
    if (needle && !`${model.id} ${model.name ?? ""}`.toLowerCase().includes(needle)) continue;
    const provider = providerOf(model);
    if (only && provider !== only) continue;
    groups.set(provider, [...(groups.get(provider) ?? []), model]);
  }
  const rank = (provider: string) => (provider === "combo" ? "" : provider);
  return [...groups]
    .sort(([a], [b]) => rank(a).localeCompare(rank(b)))
    .map(([provider, models]) => ({ provider, models }));
}

/** Every model this key can call, across chat and media types. */
export async function fetchPortalModels(key: string): Promise<PortalModel[]> {
  const paths = ["/v1/models", ...Object.keys(MODEL_KINDS).filter((k) => k !== "llm").map((k) => `/v1/models/${k}`)];
  const listings = await Promise.all(
    paths.map(async (path) => {
      const resp = await fetch(path, { headers: { Authorization: `Bearer ${key}` } });
      if (!resp.ok) throw new Error("Couldn't load the model list");
      return ((await resp.json()).data ?? []) as PortalModel[];
    }),
  );
  return mergeModels(listings);
}
