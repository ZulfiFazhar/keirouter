export type VideoState = "pending" | "done" | "failed";
export type Video = { id: string; state: VideoState; urls: string[] };

type Raw = {
  request_id?: string;
  id?: string;
  status?: string;
  state?: string;
  url?: string;
  video_url?: string;
  video?: { url?: string };
  output?: { url?: string; urls?: string[] };
  data?: { url?: string }[];
};

export const isWebUrl = (url: string | undefined): url is string => !!url && /^https?:\/\//i.test(url);

/** Reads the provider's own video reply; the gateway passes it through as is. */
export function readVideo(raw: Raw): Video {
  const found = [raw.url, raw.video_url, raw.video?.url, raw.output?.url, ...(raw.output?.urls ?? []), ...(raw.data ?? []).map((d) => d.url)];
  const urls = [...new Set(found.filter(isWebUrl))];
  const status = (raw.status || raw.state || "").toLowerCase();
  const state = /fail|error|expired|cancel/.test(status) ? "failed" : urls.length || status === "done" || status === "completed" ? "done" : "pending";
  return { id: raw.request_id || raw.id || "", state, urls };
}
