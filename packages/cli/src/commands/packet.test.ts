import { describe, expect, it, vi } from "vitest";
import { ensurePacketFromCommandAllowed } from "./packet.js";
import { AfusConfigSchema, DEFAULT_CONFIG } from "@afus/privacy";
import YAML from "yaml";

const config = AfusConfigSchema.parse(YAML.parse(DEFAULT_CONFIG));

describe("packet command", () => {
  it("gates --from commands through bash permissions", async () => {
    const approve = vi.fn(async () => true);

    await expect(ensurePacketFromCommandAllowed("rm -rf node_modules", config, approve)).rejects.toThrow(/not allowed|dangerous/i);
    expect(approve).not.toHaveBeenCalled();

    await expect(ensurePacketFromCommandAllowed("npm test", config, approve)).resolves.toBe(true);
    expect(approve).not.toHaveBeenCalled();

    await expect(ensurePacketFromCommandAllowed("node script.js", config, approve)).resolves.toBe(true);
    expect(approve).toHaveBeenCalledWith("bash", "node script.js", config);
  });
});
