import { describe, expect, it } from "vitest";
import { ENDPOINTS, curlExample, fillKey } from "./docs";

const base = "https://router.test/v1";

describe("curlExample", () => {
  it.each(ENDPOINTS.map((e) => [e.path, e] as const))("calls %s with the key", (_, endpoint) => {
    const curl = curlExample(endpoint, base, "kr_X");
    expect(curl).toContain(`https://router.test${endpoint.path.replace("{id}", "VIDEO_ID")}`);
    expect(curl).toContain("Authorization: Bearer kr_X");
  });

  it("sends valid JSON", () => {
    for (const endpoint of ENDPOINTS.filter((e) => e.body)) {
      const body = curlExample(endpoint, base, "kr_X").match(/-d '([^']*)'/)![1];
      expect(() => JSON.parse(body)).not.toThrow();
    }
  });
});

describe("fillKey", () => {
  it("replaces every placeholder, and nothing without a key", () => {
    expect(fillKey("a kr_YOUR_API_KEY b kr_YOUR_API_KEY", "kr_YOUR_API_KEY", "kr_real")).toBe("a kr_real b kr_real");
    expect(fillKey("a kr_YOUR_API_KEY", "kr_YOUR_API_KEY", "")).toBe("a kr_YOUR_API_KEY");
  });
});
