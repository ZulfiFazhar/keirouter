export type GeneratedImage = { url?: string; b64_json?: string };

/** A safe <img>/<a> source for a generated image, or null. */
export function imageSrc({ url, b64_json }: GeneratedImage): string | null {
  if (b64_json) {
    const type = b64_json.startsWith("/9j/") ? "jpeg" : b64_json.startsWith("UklGR") ? "webp" : "png";
    return `data:image/${type};base64,${b64_json}`;
  }
  return url && /^(https?:|data:image\/)/i.test(url) ? url : null;
}
