export type Endpoint = {
  method: "GET" | "POST";
  path: string;
  title: string;
  /** Example JSON body. */
  body?: object;
  /** Extra curl arguments, e.g. a file upload. */
  form?: string[];
};

const messages = [{ role: "user", content: "Hello" }];

export const ENDPOINTS: Endpoint[] = [
  { method: "GET", path: "/v1/models", title: "List the models this key can use" },
  { method: "POST", path: "/v1/chat/completions", title: "Chat (OpenAI format)", body: { model: "MODEL_ID", messages } },
  { method: "POST", path: "/v1/messages", title: "Chat (Anthropic format)", body: { model: "MODEL_ID", max_tokens: 1024, messages } },
  { method: "POST", path: "/v1/responses", title: "Responses (OpenAI format)", body: { model: "MODEL_ID", input: "Hello" } },
  { method: "POST", path: "/v1/embeddings", title: "Embeddings", body: { model: "MODEL_ID", input: "Hello" } },
  { method: "POST", path: "/v1/images/generations", title: "Generate images", body: { model: "MODEL_ID", prompt: "A red bicycle", n: 1 } },
  { method: "POST", path: "/v1/audio/speech", title: "Text to speech", body: { model: "MODEL_ID", input: "Hello", voice: "alloy" } },
  { method: "POST", path: "/v1/audio/transcriptions", title: "Speech to text", form: ["model=MODEL_ID", "file=@audio.mp3"] },
  { method: "POST", path: "/v1/videos/generations", title: "Start a video", body: { model: "MODEL_ID", prompt: "A red bicycle" } },
  { method: "GET", path: "/v1/videos/{id}", title: "Check a video (add model and account_id from the start response)" },
  { method: "POST", path: "/v1/search", title: "Web search", body: { model: "MODEL_ID", query: "KeiRouter" } },
  { method: "POST", path: "/v1/web/fetch", title: "Fetch a web page", body: { model: "MODEL_ID", url: "https://example.com" } },
  {
    method: "POST",
    path: "/v1/systemone",
    title: "System One: typed answers with probabilities",
    body: { model: "MODEL_ID", state: "I was charged twice", questions: { billing: { type: "noul", instructions: "Is this about billing?" } } },
  },
  { method: "GET", path: "/v1/keys/me/usage", title: "This key's usage and limits" },
];

export function curlExample({ path, body, form }: Endpoint, baseUrl: string, key: string): string {
  let url = baseUrl.replace(/\/v1$/, "") + path.replace("{id}", "VIDEO_ID");
  if (path === "/v1/videos/{id}") url += "?model=MODEL_ID&account_id=ACCOUNT_ID";
  const lines = [`curl "${url}"`, `-H "Authorization: Bearer ${key}"`];
  if (body) lines.push(`-H "Content-Type: application/json"`, `-d '${JSON.stringify(body)}'`);
  for (const field of form ?? []) lines.push(`-F "${field}"`);
  if (path === "/v1/audio/speech") lines.push("-o speech.mp3");
  return lines.join(" \\\n  ");
}

export function fillKey(text: string, placeholder: string, key: string): string {
  return key ? text.replaceAll(placeholder, key) : text;
}
