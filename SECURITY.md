# Security Policy

Afus is a local-first coding agent. Please treat it as pre-1.0 software until a formal stable release is published.

## Reporting vulnerabilities

Please report suspected vulnerabilities privately to the project maintainers instead of opening a public issue with exploit details.

Until GitHub Private Vulnerability Reporting is enabled for the public repository, use `security@afus.dev` for private reports. After the repository is public, maintainers should also enable GitHub Security Advisories and link that private reporting form here.

Include:

- Afus version or commit SHA
- operating system and Node.js version
- affected command or package
- minimal reproduction steps
- whether cloud provider context, local sessions, or command execution is involved

## Security-sensitive areas

High-priority areas include:

- path traversal or symlink escapes
- accidental cloud context disclosure
- command execution bypasses
- session/audit persistence of secrets
- API key handling
- package installation or update risks

## Current status

Afus is not yet recommended for untrusted repositories without extra care. Use explicit approvals, review cloud packets before sending, and keep `.afusignore`/permission settings conservative.
