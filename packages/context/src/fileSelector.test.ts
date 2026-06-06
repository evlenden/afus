import { describe, expect, it } from "vitest";
import { selectFilesForPacket } from "./fileSelector.js";

describe("selectFilesForPacket", () => {
  it("deduplicates explicit files first, skips ignored/build artifacts, and ranks relevant source/test files", () => {
    const selected = selectFilesForPacket(
      [
        "dist/bundle.js",
        "node_modules/lib/index.js",
        "src/auth/session.ts",
        "src/ui/Button.tsx",
        "tests/session.spec.ts",
        "README.md",
        "package.json",
        "large.log"
      ],
      ["README.md", "src/auth/session.ts"],
      { maxFiles: 5, fileSizes: { "large.log": 2_000_000, "src/auth/session.ts": 500 } }
    );

    expect(selected).toEqual(["README.md", "src/auth/session.ts", "tests/session.spec.ts", "package.json", "src/ui/Button.tsx"]);
    expect(selected).not.toContain("dist/bundle.js");
    expect(selected).not.toContain("node_modules/lib/index.js");
    expect(selected).not.toContain("large.log");
  });
});
