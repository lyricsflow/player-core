---
name: superpowers
description: Jesse Vincent's (obra) superpowers software development methodology and agent discipline framework. Enforces rigorous engineering habits: socratic brainstorming and architectural alignment before modifying code, git worktree isolation, checkpoint-driven execution plans, strict test-driven development (TDD red-green-refactor), and subagent peer reviews before concluding tasks.
---

# Superpowers: Software Engineering Discipline

A disciplined process layer for autonomous coding agents, preventing premature code generation through structured engineering workflows.

## The Core Stages

```
[Brainstorm & Design] ──> [Worktree Isolation] ──> [TDD: Red-Green-Refactor] ──> [Peer Review] ──> [Verification Gate]
```

### Stage 1: Socratic Brainstorming (`/brainstorming`)
- Never touch implementation code on a vague prompt.
- Ask clarifying questions to surface unstated requirements, boundary conditions, and performance goals.
- Explore architectural trade-offs with the user before committing to a design.

### Stage 2: Workspace & Worktree Isolation
- Keep the main working branch pristine.
- Isolate major experiments or refactors in dedicated branches or git worktrees.
- Perform changes atomically so broken intermediate states never contaminate production trees.

### Stage 3: Test-Driven Development (TDD)
Enforce the strict Red-Green-Refactor discipline:
1. **Red**: Write a failing unit or integration test first that specifies the desired behavior.
2. **Execute**: Run the test to confirm it fails for the expected reason (not a syntax error).
3. **Green**: Write the minimal implementation code necessary to pass the test.
4. **Refactor**: Clean up the code while keeping all tests green.

### Stage 4: Subagent Peer Review
- Before marking any complex task complete, invoke a review agent or execute a fresh review pass.
- Review criteria:
  - Did the changes match the approved architecture?
  - Are edge cases (null inputs, timeouts, concurrency) handled?
  - Does the code adhere to project styling and security guidelines?

### Stage 5: Clean Completion
- Remove temporary test scratchpads, dead debugging logs, and unused imports.
- Prepare clear, conventional git commits summarizing the precise rationale and verification evidence.

