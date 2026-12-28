/** Calls a /v1 endpoint with the visitor's key; throws the gateway's message. */
export async function keyFetch(apiKey: string, path: string, body?: FormData | object): Promise<Response> {
  const form = body instanceof FormData;
  const resp = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${apiKey}`, ...(body && !form ? { "Content-Type": "application/json" } : {}) },
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({}));
    throw new Error(data.error?.message || "The request didn't go through");
  }
  return resp;
}

export type MediaModel = { id: string; name?: string; price_per_request_usd?: number };
