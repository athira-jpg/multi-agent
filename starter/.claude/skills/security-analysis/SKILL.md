---
description: Identify evidence-backed application security risks and practical mitigations during code review.
---

# Security Analysis

Review changed code for exploitable security weaknesses. Tie every finding to the exact code path and avoid reporting theoretical risks without evidence.

## Review areas

- Injection: SQL, shell, template, and HTML injection; verify parameterization and escaping at the sink.
- Authentication and authorization: missing checks, insecure trust boundaries, and object-level access control.
- Secrets and sensitive data: hardcoded credentials, accidental logging, unsafe storage, and exposure in responses.
- Input validation: untrusted input handling, path traversal, unsafe deserialization, and oversized payloads.
- Web risks: CSRF, XSS, insecure redirects, permissive CORS, and unsafe cookie/session settings.
- Cryptography and transport: weak algorithms, missing TLS assumptions, and improper randomness.

## Reporting standard

State the attacker-controlled input, vulnerable operation, realistic impact, and specific mitigation. Use critical/high only when exploitability and impact justify it. Include a precise file and line; do not guess missing context.