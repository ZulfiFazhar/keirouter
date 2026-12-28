import { describe, expect, it } from "vitest";
import { imageSrc } from "./images";

describe("imageSrc", () => {
  it("uses the url when the provider returns one", () => {
    expect(imageSrc({ url: "https://example.test/a.png" })).toBe("https://example.test/a.png");
  });

  it("builds a data url from base64, sniffing the type", () => {
    expect(imageSrc({ b64_json: "/9j/abc" })).toBe("data:image/jpeg;base64,/9j/abc");
    expect(imageSrc({ b64_json: "iVBORabc" })).toBe("data:image/png;base64,iVBORabc");
  });

  it("refuses anything that isn't a web or data image", () => {
    expect(imageSrc({ url: "javascript:alert(1)" })).toBeNull();
    expect(imageSrc({})).toBeNull();
  });
});
