import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@afus/agent": path.resolve(__dirname, "packages/agent/src/index.ts"),
      "@afus/context": path.resolve(__dirname, "packages/context/src/index.ts"),
      "@afus/privacy": path.resolve(__dirname, "packages/privacy/src/index.ts"),
      "@afus/providers": path.resolve(__dirname, "packages/providers/src/index.ts"),
      "@afus/storage": path.resolve(__dirname, "packages/storage/src/index.ts"),
      "@afus/tools": path.resolve(__dirname, "packages/tools/src/index.ts")
    }
  }
});
