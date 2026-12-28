import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandLockup } from "./BrandLockup";

const render = (props: Parameters<typeof BrandLockup>[0]) => renderToStaticMarkup(createElement(BrandLockup, props));

describe("BrandLockup", () => {
  it("keeps the display name next to a custom logo", () => {
    const html = render({ name: "Zulvis Router", logoUrl: "data:image/png;base64,AAAA" });
    expect(html).toContain('src="data:image/png;base64,AAAA"');
    expect(html).toContain(">Zulvis Router</span>");
  });

  it("uses the built-in mark without a custom logo", () => {
    const html = render({ name: "Zulvis Router", logoUrl: "" });
    expect(html).toContain("<svg");
    expect(html).not.toContain("<img");
    expect(html).toContain(">Zulvis Router</span>");
  });

  it("shows only the logo when the name is hidden", () => {
    const html = render({ name: "Zulvis Router", logoUrl: "data:x", hideName: true });
    expect(html).toContain("<img");
    expect(html).toContain('alt="Zulvis Router"');
    expect(html).not.toContain("<span");
  });
});
