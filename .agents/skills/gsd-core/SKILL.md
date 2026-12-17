---
name: gsd-core
description: Open GSD (Git. Ship. Done.) context-engineering and spec-driven execution framework. Enforces structured phase loops, specification-first coding, milestone gating, and context degradation prevention for complex software projects.
---

# GSD Core (Git. Ship. Done.)

A spec-driven framework for engineering agents to maintain velocity, context precision, and verifiable progress across long multi-step software tasks.

## The Core Philosophy

1. **Spec First, Code Second**: Code without a written, validated spec drifts into chaos. Every significant component starts with a minimal specification detailing inputs, outputs, error states, and invariants.
2. **Context Anti-Rot**: As conversations grow long, LLM attention degrades. GSD externalizes critical state into persistent workspace artifacts (`TODO.md`, `ROADMAP.md`, `architecture.md`) rather than relying on LLM memory.
3. **Atomic Milestones**: Tasks are executed as discrete, verifiable chunks that compile and pass tests before moving to the next milestone.

---

## The GSD Execution Loop

```
┌────────────────────────────────────────────────────────┐
│ 1. SPECIFY: Define interface, contracts, & acceptance  │
└──────────────────────────┬─────────────────────────────┘
                           ▼
┌────────────────────────────────────────────────────────┐
│ 2. PLAN: Break into atomic milestone tasks             │
└──────────────────────────┬─────────────────────────────┘
                           ▼
┌────────────────────────────────────────────────────────┐
│ 3. EXECUTE: Implement one milestone at a time          │
└──────────────────────────┬─────────────────────────────┘
                           ▼
┌────────────────────────────────────────────────────────┐
│ 4. VALIDATE: Run verification gates on live code       │
└──────────────────────────┬─────────────────────────────┘
                           ▼
┌────────────────────────────────────────────────────────┐
│ 5. CHECKPOINT: Commit atomically & update state ledger │
└────────────────────────────────────────────────────────┘
```

## Practical Rules for Agents

- **Milestone Gating**: Never start Milestone N+1 if Milestone N has failing tests or unverified code.
- **State Externalization**: Update disk files when state changes so if context truncates or reloads, the full roadmap is immediately readable from disk.
- **Spec Integrity**: Never silently alter a spec to make broken code look passing. If a spec needs revision, discuss the change explicitly.

