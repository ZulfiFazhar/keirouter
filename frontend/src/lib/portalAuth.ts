// The portal accepts either a key id (read-only usage) or the API key itself.
// Key ids are UUIDs, or "n9:…" for keys imported from 9router. Anything else is
// a key, because the key prefix is configurable.
const KEY_ID = /^(n9:.+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export type PortalCredential = { kind: "id" | "key"; value: string };

export function parsePortalCredential(input: string): PortalCredential | null {
  const value = input.trim();
  if (!value) return null;
  return { kind: KEY_ID.test(value) ? "id" : "key", value };
}
