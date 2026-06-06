import { describe, expect, it } from "vitest";
import { scanSecrets } from "./secretScanner.js";

function kindsFor(text: string) {
  return scanSecrets(text).map((f) => f.kind);
}

describe("existing patterns", () => {
  it("detects aws_access_key", () => {
    expect(kindsFor("key=AKIA1234567890ABCDEF")).toContain("aws_access_key");
  });

  it("detects github_token", () => {
    expect(kindsFor("ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef")).toContain("github_token");
  });

  it("detects openai_key", () => {
    expect(kindsFor("sk-aaaa1234567890abcdefghij")).toContain("openai_key");
  });

  it("detects anthropic_key", () => {
    expect(kindsFor("sk-ant-aaaa1234567890abcdefghij")).toContain("anthropic_key");
  });

  it("detects jwt_like", () => {
    expect(kindsFor("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.signature")).toContain("jwt_like");
  });

  it("detects env_secret", () => {
    expect(kindsFor("API_KEY=supersecretvalue123")).toContain("env_secret");
  });

  it("detects private_key", () => {
    expect(kindsFor("-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----")).toContain("private_key");
  });

  it("detects database_url", () => {
    expect(kindsFor("postgres://user:pass@host:5432/db")).toContain("database_url");
  });
});

describe("stripe_key", () => {
  it("detects Stripe live secret key", () => {
    const token = "sk" + "_live_" + "a".repeat(24);
    expect(kindsFor(token)).toContain("stripe_key");
  });

  it("detects Stripe live publishable key", () => {
    const token = "pk" + "_live_" + "b".repeat(24);
    expect(kindsFor(token)).toContain("stripe_key");
  });

  it("detects Stripe live restricted key", () => {
    const token = "rk" + "_live_" + "c".repeat(24);
    expect(kindsFor(token)).toContain("stripe_key");
  });

  it("does not flag Stripe test keys", () => {
    expect(kindsFor("sk_test_abcdefghijklmnopqrstuvwxyz")).not.toContain("stripe_key");
  });

  it("does not flag short values after sk_live_", () => {
    expect(kindsFor("sk_live_short")).not.toContain("stripe_key");
  });
});

describe("npm_token", () => {
  it("detects npm token (36 hex chars)", () => {
    expect(kindsFor("npm_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij")).toContain("npm_token");
  });

  it("does not flag npm_ with fewer than 36 chars", () => {
    expect(kindsFor("npm_SHORT")).not.toContain("npm_token");
  });
});

describe("pypi_token", () => {
  it("detects PyPI API token", () => {
    const token = "pypi-" + "a".repeat(50);
    expect(kindsFor(token)).toContain("pypi_token");
  });

  it("detects long PyPI token with mixed chars", () => {
    const token = "pypi-AgEIcHlwaS5vcmcCJGFiY2RlZmdo_-ijklmnopqrstuvwxyz1234567890";
    expect(kindsFor(token)).toContain("pypi_token");
  });

  it("does not flag short pypi- values", () => {
    expect(kindsFor("pypi-tooshort")).not.toContain("pypi_token");
  });
});

describe("slack_token", () => {
  it("detects Slack bot token", () => {
    const token = "xoxb" + "-" + "1".repeat(20);
    expect(kindsFor(token)).toContain("slack_token");
  });

  it("detects Slack user token", () => {
    const token = "xoxp" + "-" + "2".repeat(20);
    expect(kindsFor(token)).toContain("slack_token");
  });

  it("detects Slack app-level token", () => {
    const token = "xoxa" + "-" + "3".repeat(20);
    expect(kindsFor(token)).toContain("slack_token");
  });

  it("does not flag short xoxb- values", () => {
    expect(kindsFor("xoxb-short")).not.toContain("slack_token");
  });
});
describe("bearer_token", () => {
  it("detects Authorization Bearer header", () => {
    expect(kindsFor("Authorization: Bearer eyJhbGciOiJIUzI1NiJ9")).toContain("bearer_token");
  });

  it("detects case-insensitive authorization header", () => {
    expect(kindsFor("authorization: bearer eyJhbGciOiJIUzI1NiJ9")).toContain("bearer_token");
  });

  it("detects bearer with extra whitespace", () => {
    expect(kindsFor("Authorization:  Bearer  sometoken12345678")).toContain("bearer_token");
  });

  it("does not flag short bearer values", () => {
    expect(kindsFor("Authorization: Bearer short")).not.toContain("bearer_token");
  });
});

describe("azure_conn_str", () => {
  it("detects Azure Storage account connection string", () => {
    const conn = "DefaultEndpointsProtocol=https;AccountName=myaccount;AccountKey=abc123def456ghi789==";
    expect(kindsFor(conn)).toContain("azure_conn_str");
  });

  it("detects Azure Service Bus connection string", () => {
    const conn = "Endpoint=sb://mynamespace.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=abc123def456ghi789jkl012mno==";
    expect(kindsFor(conn)).toContain("azure_conn_str");
  });

  it("does not flag a plain HTTPS URL", () => {
    expect(kindsFor("https://example.azure.com/path")).not.toContain("azure_conn_str");
  });
});

describe("json_secret", () => {
  it("detects JSON password field", () => {
    expect(kindsFor('{"password": "my_super_secret_value"}')).toContain("json_secret");
  });

  it("detects JSON secret field", () => {
    expect(kindsFor('{"secret": "top_secret_1234"}')).toContain("json_secret");
  });

  it("detects JSON api_key field", () => {
    expect(kindsFor('{"api_key": "key_12345678"}')).toContain("json_secret");
  });

  it("detects JSON token field", () => {
    expect(kindsFor('{"token": "tok_abcdefgh"}')).toContain("json_secret");
  });

  it("detects JSON client_secret field", () => {
    expect(kindsFor('{"client_secret": "cs_abcdefghij"}')).toContain("json_secret");
  });

  it("does not flag JSON fields with short values (likely not secrets)", () => {
    expect(kindsFor('{"token": "abc"}')).not.toContain("json_secret");
  });

  it("does not flag non-secret JSON fields", () => {
    expect(kindsFor('{"username": "alice", "email": "alice@example.com"}')).not.toContain("json_secret");
  });
});
