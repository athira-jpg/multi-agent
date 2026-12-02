---
description: Evaluate TypeScript code for type safety, clear contracts, and maintainable language patterns.
---

# TypeScript Patterns

Prefer precise types that make invalid states difficult to represent, while keeping APIs understandable.

## Review areas

- Avoid `any` when `unknown`, generics, or a discriminated union expresses the contract.
- Narrow untrusted values before use and preserve runtime validation at external boundaries.
- Prefer exhaustive handling of tagged unions and explicit return types for exported APIs.
- Use optional properties and nullability intentionally; avoid non-null assertions without proof.
- Keep interfaces and types aligned with runtime behavior, including error cases.
- Avoid type assertions that conceal incompatible data or weaken schema validation.

## Reporting standard

Report only a concrete safety or maintainability benefit. Identify the affected type or expression and suggest a small replacement pattern; do not recommend type-system ceremony without practical value.