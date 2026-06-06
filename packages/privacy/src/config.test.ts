import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { AfusConfigSchema, DEFAULT_CONFIG, applyUntrustedMode } from "./config.js";

describe("untrusted repo safe mode", () => {
  it("defaults off but can apply conservative permissions when enabled", () => {
    const config = AfusConfigSchema.parse(YAML.parse(DEFAULT_CONFIG));
    expect(config.security.untrusted_mode).toBe(false);

    const hardened = applyUntrustedMode({ ...config, security: { untrusted_mode: true } });

    expect(hardened.permissions.read.default).toBe("ask");
    expect(hardened.permissions.edit.default).toBe("ask");
    expect(hardened.permissions.bash.default).toBe("deny");
    expect(hardened.local.allowRemote).toBe(false);
  });
});
