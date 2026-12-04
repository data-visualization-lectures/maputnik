import { describe, it, expect } from "vitest";
import { isFilterReady } from "./filterops";

describe("isFilterReady", () => {
  it("is not ready when the value is empty", () => {
    expect(isFilterReady(["==", "name", ""])).toBe(false);
    expect(isFilterReady(["in", "name", "", ""])).toBe(false);
    expect(isFilterReady(["==", "name"])).toBe(false);
  });

  it("is ready once a value is entered", () => {
    expect(isFilterReady(["==", "name", "Tokyo"])).toBe(true);
    expect(isFilterReady(["in", "name", "a", ""])).toBe(true);
    expect(isFilterReady([">", "scalerank", 0])).toBe(true);
    expect(isFilterReady(["==", "visible", false])).toBe(true);
  });

  it("is always ready for has and !has", () => {
    expect(isFilterReady(["has", "name"])).toBe(true);
    expect(isFilterReady(["!has", "name"])).toBe(true);
  });
});
