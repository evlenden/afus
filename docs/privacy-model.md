# Privacy Model

Afus is local-first. Cloud escalation is manual-only and requires packet preview/approval. `.afusignore` and `privacy.never_send` exclude sensitive paths. Secret scanning redacts common credentials before preview or cloud calls. Audit records store metadata and packet hashes by default, not raw secrets.
