---
name: verification-before-completion
description: Jesse Vincent's (obra) verification-before-completion skill. Enforces the Iron Law of agent development - NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE. Requires running commands freshly, inspecting full exit codes and test output, and providing proof before stating any task, fix, or feature is finished.
---

# Verification Before Completion

## The Iron Law

> **NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE.**
> *If you have not executed the verification command in the current turn and inspected the full output, you cannot claim the feature works or the bug is resolved.*

---

## The 5-Step Verification Gate

Every time you are about to declare a task finished, bug fixed, or test passing, you MUST execute this 5-step gate:

```
1. IDENTIFY ──> 2. RUN ──> 3. READ ──> 4. VERIFY ──> 5. CONCLUDE
```

1. **IDENTIFY**: Determine the exact, reproducible command that proves the assertion:
   - Python unit test / syntax check: `python -m py_compile ...` / `pytest`
   - Node / JavaScript lint & test: `npm test` / `node --check ...`
   - API endpoint check: `curl -i -X POST ...`
   - CSS / UI rendering test: verifying DOM state, computed styles, or snapshot.

2. **RUN**: Execute the complete verification command in the terminal.
   - Do NOT run partial or truncated commands.
   - Do NOT assume prior runs apply if any file was touched afterwards.

3. **READ**: Read the entire terminal output:
   - Check the exact exit code (`0`).
   - Read failure counts, traceback details, or error warnings.

4. **VERIFY**: Does the terminal output genuinely prove the fix?
   - If ANY test fails or throws an exception:
     - Halt immediately.
     - State the failure openly and paste the relevant log error.
     - Formulate a patch to fix the underlying issue.
   - If all tests pass:
     - Capture the exact command and summary output as evidence.

5. **CONCLUDE**: State the completion claim accompanied by the verification output.

---

## Anti-Patterns & Banned Behaviors

- **Banned**: Optimistic assumptions (*"This should now work."*, *"The fix seems correct."*, *"This probably fixes the issue."*).
- **Banned**: Premature celebration (*"Great! All done!"*) before running tests.
- **Banned**: Trusting old terminal logs or memory from earlier conversation steps.
- **Required**: Hard evidence before assertion, every single time.

