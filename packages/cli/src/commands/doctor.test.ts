import { describe, expect, it } from "vitest";
import { isNodeVersionOk } from "./doctor.js";

describe("doctorCommand", () => {
  it("requires Node.js >=22 matching package.json engines field", () => {
    expect(isNodeVersionOk("20.0.0")).toBe(false);
    expect(isNodeVersionOk("21.9.0")).toBe(false);
    expect(isNodeVersionOk("22.0.0")).toBe(true);
    expect(isNodeVersionOk("22.11.0")).toBe(true);
    expect(isNodeVersionOk("24.0.0")).toBe(true);
  });
});
