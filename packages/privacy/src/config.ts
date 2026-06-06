import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";

export const AfusConfigSchema = z.object({
  local: z.object({
    provider: z.string().default("llama.cpp"),
    model: z.string(),
    baseUrl: z.string().url().optional(),
    apiKey: z.string().optional(),
    apiKeyFile: z.string().optional(),
    allowRemote: z.boolean().default(false),
    temperature: z.number().default(0.1),
    maxTokens: z.number().int().positive().optional()
  }),
  cloud: z.object({ provider: z.string().default("anthropic"), model: z.string(), mode: z.literal("manual_only").default("manual_only") }),
  privacy: z.object({ require_confirmation: z.boolean().default(true), audit_cloud_calls: z.boolean().default(true), never_send: z.array(z.string()).default([]) }),
  security: z.object({ untrusted_mode: z.boolean().default(false) }).default({ untrusted_mode: false }),
  permissions: z.object({
    read: z.object({ default: z.enum(["allow", "ask", "deny"]).default("allow") }),
    edit: z.object({ default: z.enum(["allow", "ask", "deny"]).default("ask") }),
    bash: z.object({ default: z.enum(["allow", "ask", "deny"]).default("ask"), allow: z.array(z.string()).default([]), deny: z.array(z.string()).default([]) })
  }),
  context: z.object({ max_cloud_tokens: z.number().default(12000), include_git_diff: z.boolean().default(true), include_test_output: z.boolean().default(true), include_local_attempts: z.boolean().default(true) })
});
export type AfusConfig = z.infer<typeof AfusConfigSchema>;

export function applyUntrustedMode(config: AfusConfig): AfusConfig {
  if (!config.security.untrusted_mode) return config;
  return {
    ...config,
    local: { ...config.local, allowRemote: false },
    permissions: {
      read: { ...config.permissions.read, default: "ask" },
      edit: { ...config.permissions.edit, default: "ask" },
      bash: { ...config.permissions.bash, default: "deny", allow: [], deny: Array.from(new Set([...config.permissions.bash.deny, "*"])) }
    }
  };
}

export const DEFAULT_CONFIG = `local:
  # Local-first default. For hosted API testing, set provider to one of:
  # openai-compatible, openai, anthropic, gemini
  # Hosted API providers require allowRemote: true because repo context leaves this machine.
  provider: llama.cpp
  # Start llama-server on this URL, e.g.:
  # llama-server -m /opt/models/qwen2.5-coder-3b/Qwen2.5-Coder-3B-Instruct-Q5_K_M.gguf -c 4096 --host 127.0.0.1 --port 8081
  baseUrl: http://127.0.0.1:8081
  # Optional: point to a file containing the llama-server API key instead of storing secrets in .afus.yml.
  # apiKeyFile: /root/.qwen-coder-api-key
  model: Qwen2.5-Coder-3B-Instruct-Q5_K_M.gguf
  temperature: 0.1
cloud:
  provider: anthropic
  model: claude-sonnet
  mode: manual_only
privacy:
  require_confirmation: true
  audit_cloud_calls: true
  never_send:
    - ".env*"
    - "secrets/**"
    - "customer_data/**"
    - "*.pem"
    - "*.key"
    - "prisma/*.db"
    - "data/**"
security:
  # Set true when opening an unfamiliar repository. This forces read approvals,
  # keeps edits approval-gated, denies shell by default, and keeps local providers loopback-only.
  untrusted_mode: false
permissions:
  read:
    default: allow
  edit:
    default: ask
  bash:
    default: ask
    allow:
      - "npm test"
      - "npm run test"
      - "npm run build"
      - "pytest"
      - "git status"
      - "git diff"
    deny:
      - "rm -rf *"
      - "sudo *"
      - "curl * | sh"
      - "git push"
      - "scp *"
      - "ssh *"
context:
  max_cloud_tokens: 12000
  include_git_diff: true
  include_test_output: true
  include_local_attempts: true
`;
export const DEFAULT_IGNORE = `.env*
secrets/**
customer_data/**
*.pem
*.key
prisma/*.db
data/**
node_modules/**
dist/**
.git/**
`;

export function loadConfig(cwd = process.cwd()): AfusConfig {
  const file = path.join(cwd, ".afus.yml");
  if (!fs.existsSync(file)) throw new Error(`Missing .afus.yml. Run afus init in ${cwd}.`);
  return applyUntrustedMode(AfusConfigSchema.parse(YAML.parse(fs.readFileSync(file, "utf8"))));
}
