# AI Process Transcript

This folder preserves the prompts, disagreements, and verification trail behind Eventide. It is a
**curated transcript**, not a raw model log: the original agent output was condensed, reordered, and
edited for readability. The requirements, decisions, code references, and test numbers are the real
ones that shaped the repository.

The point is not to show that AI was used. It is to show how it was constrained:

1. Three reviewers analysed the same PDF **independently**, before seeing each other's conclusions.
2. They were asked to **contradict** each other on the decisions that actually matter.
3. A single written contract was produced **before** implementation started.
4. Every claim was checked against executable proof: tests, builds, and a live browser run.

## Files

| File | Contents |
| --- | --- |
| [`01-design-debate.md`](./01-design-debate.md) | Requirement extraction, the three independent reviews, the contradictions, and the synthesised contract. |
| [`02-implementation-and-verification.md`](./02-implementation-and-verification.md) | Build order, defects found while implementing, test growth to 111, and the verification log. |

## Reviewers

| Role | Mandate |
| --- | --- |
| **Reviewer A — API & domain** | Model the booking domain, define the HTTP contract, and find ambiguous business rules in the PDF. |
| **Reviewer B — Security & abuse** | Assume the API is hostile input. Attack authentication, authorisation, injection, and data exposure. |
| **Reviewer C — Concurrency & TDD** | Assume two requests arrive at the same instant. Define the tests that would catch lost updates and double refunds. |

## Ground rules given to every reviewer

- The PDF is the only product source of truth.
- The approved stack is Express + TypeScript + MongoDB and React + Tailwind. Anything else requires
  explicit approval.
- No hand-waving: every recommendation must name the endpoint, field, status code, or test that
  proves it.
- If a requirement is ambiguous, state the ambiguity and pick the least surprising interpretation.
- Contradict the other reviewers where their incentives produce different answers.

## Reproducing the verification

```bash
npm install
npm test --workspace backend            # 111 tests
npm run test:coverage --workspace backend
npm run build --workspace backend
npm run build --workspace frontend
```

The live browser checklist and coverage tables live in [`../TEST_REPORT.md`](../TEST_REPORT.md).
