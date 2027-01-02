import { describe, it, expect } from "vitest";
import { createLatestRequestTracker } from "./latest-request";

describe("createLatestRequestTracker", () => {
  it("accepts the result of the only request", () => {
    const start = createLatestRequestTracker();
    const isLatest = start();
    expect(isLatest()).toBe(true);
  });

  it("rejects an earlier request once a newer one has started", () => {
    const start = createLatestRequestTracker();
    const first = start();
    const second = start();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });

  it("tracks independent kinds of requests separately", () => {
    const fonts = createLatestRequestTracker()();
    const icons = createLatestRequestTracker()();
    expect(fonts()).toBe(true);
    expect(icons()).toBe(true);
  });
});
