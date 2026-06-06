# Afus Limitations

Afus is early software.

## Current limitations

- Afus is not an OS sandbox. Shell commands still run on the host after approval.
- Secret detection is best-effort and cannot guarantee perfect redaction.
- The lightweight browser validator simulates common HTML interactions but is not a full browser engine.
- Local small models can emit malformed JSON actions; Afus repairs/rejects some formats but cannot guarantee perfect model behavior.
- Cloud escalation requires human approval, but users must still inspect the full packet carefully.
- Package publishing is not automated yet.

## Planned improvements

- Optional Playwright screenshot/video validation.
- Better cost estimation for hosted providers.
- More fixture-based acceptance scenarios.
- Stronger structured-output retries for local models.
- Optional containerized shell sandboxing.
