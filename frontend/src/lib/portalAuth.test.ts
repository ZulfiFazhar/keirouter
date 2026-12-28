import { describe, expect, it } from "vitest";
import { parsePortalCredential } from "./portalAuth";

describe("parsePortalCredential", () => {
  it("reads a UUID as a key id", () => {
    expect(parsePortalCredential(" 3f2b8c1e-9d4a-4e7b-a1c2-5f6d7e8a9b0c ")).toEqual({
      kind: "id",
      value: "3f2b8c1e-9d4a-4e7b-a1c2-5f6d7e8a9b0c",
    });
  });

  it("reads an imported 9router key id as an id", () => {
    expect(parsePortalCredential("n9:abc-123")).toEqual({ kind: "id", value: "n9:abc-123" });
  });

  it.each(["kr_AbC123", "zulvis_AbC123", "sk-AbC123", "team-x-AbC123"])("reads %s as an API key", (key) => {
    expect(parsePortalCredential(key)).toEqual({ kind: "key", value: key });
  });

  it("ignores blank input", () => {
    expect(parsePortalCredential("   ")).toBeNull();
  });
});
