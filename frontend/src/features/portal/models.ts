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

/** Groups matching models by provider; chains ("combo") come first. */
export function groupModels(models: PortalModel[], query: string, kind: string) {
  const needle = query.trim().toLowerCase();
  const groups = new Map<string, PortalModel[]>();
  for (const model of models) {
    if (kind && model.kind !== kind) continue;
    if (needle && !`${model.id} ${model.name ?? ""}`.toLowerCase().includes(needle)) continue;
    const provider = model.provider || model.owned_by;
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
