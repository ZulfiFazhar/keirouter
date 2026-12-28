import { describe, expect, it } from "vitest";
import { readVideo } from "./video";

describe("readVideo", () => {
  it("reads a submitted job under either id field", () => {
    expect(readVideo({ request_id: "a", status: "pending" })).toEqual({ id: "a", state: "pending", urls: [] });
    expect(readVideo({ id: "b", state: "queued" })).toEqual({ id: "b", state: "pending", urls: [] });
  });

  it.each([
    { video: { url: "https://x.test/v.mp4" } },
    { url: "https://x.test/v.mp4" },
    { video_url: "https://x.test/v.mp4" },
    { output: { urls: ["https://x.test/v.mp4"] } },
    { data: [{ url: "https://x.test/v.mp4" }] },
  ])("finds the finished video in %j", (body) => {
    expect(readVideo(body)).toMatchObject({ state: "done", urls: ["https://x.test/v.mp4"] });
  });

  it("stops on a failed or expired job", () => {
    expect(readVideo({ status: "failed" }).state).toBe("failed");
    expect(readVideo({ status: "expired" }).state).toBe("failed");
  });

  it("drops links that aren't web addresses", () => {
    expect(readVideo({ url: "javascript:alert(1)", status: "done" }).urls).toEqual([]);
  });
});
