---
name: security-audit
description: Cloudflare's structured 6-phase vulnerability assessment and security auditing framework. Use when auditing codebases, APIs, server backends, or desktop applications for real, exploitable vulnerabilities, mapping trust boundaries, testing OWASP attack classes, generating structured JSON findings, validating candidates with independent verifiers, and producing target-neutral security audit reports.
---

# Cloudflare Security Audit Skill

Autonomous security auditing and penetration testing framework based on Cloudflare's 6-phase vulnerability discovery methodology.

## Operating Principles & Golden Rules

1. **Authorized Use Only**: Only audit authorized codebases and systems under test. Never conduct denial-of-service tests or destructive exploitation.
2. **Exploitation Over Hypothesis**: Suspected bugs are merely *candidates* until verified with working evidence or concrete proof-of-concept (PoC).
3. **Target-Neutral Ledgers**: Record intermediate findings in structured JSON ledgers (`findings.json`) before drawing conclusions.
4. **Independent Record Verification**: Subject every candidate finding to strict adversarial verification to eliminate hallucinations and false positives.

---

## The 6-Phase Audit Workflow

### Phase 1: Reconnaissance & Trust Boundary Mapping
- Map the codebase architecture, server entry points, public IPC/API channels, and dependencies.
- Identify trust boundaries:
  - User input $\rightarrow$ Server query or file operation
  - Electron Renderer $\rightarrow$ Main process IPC (`invoke`, `send`, `contextBridge`)
  - Web client $\rightarrow$ Public endpoints, websockets, protocol handlers (`lyricsflow://`)
  - Auth barriers: Cookies, bearer tokens, OAuth callbacks, role-based authorization

### Phase 2: Coverage-Led Attack-Class Hunting
Systematically audit against the critical vulnerability attack classes:
1. **Broken Object-Level Authorization (BOLA/IDOR)**:
   - Check if an authenticated user can read or modify another user's profile, playlists, favorites, or submissions by tampering with IDs or handles.
2. **Injection & Template Injection**:
   - Parameterized SQL queries vs. string concatenation in SQLite/Postgres.
   - Shell/command execution (`child_process.exec`, `subprocess.run`).
   - SVG and XML external entity injection in TTML or lyrics parsers.
3. **Cross-Site Scripting (XSS) & DOM-Clobbering**:
   - InnerHTML usage, unsanitized user-generated content (artist names, lyrics lines, synced annotations).
   - Enforce DOMPurify and strict Content Security Policy (`script-src 'self'`).
4. **Authentication & Session Flaws**:
   - OAuth redirect URI poisoning, token forgery, insecure cookie flags (`HttpOnly`, `SameSite=Strict`, `Secure`).
   - Brute-force vulnerabilities, missing login rate limits, and absent bot honeypots.
5. **Data Exposure & Secrets Leakage**:
   - Leaked API keys or master tokens in client bundles.
   - Over-fetching database records in API responses.

### Phase 3: Candidate Validation & Proof-of-Concept
- For every suspected vulnerability, construct a minimal, non-destructive proof-of-concept test.
- Verify whether defensive controls (sanitization, CSP, ORM parameters, rate-limiters) genuinely block the attack vector.

### Phase 4: Structured Output & Ledger Logging
Record candidate findings in `findings.json` adhering to the standard schema:
```json
{
  "findings": [
    {
      "id": "SEC-001",
      "title": "Vulnerability Title",
      "severity": "CRITICAL | HIGH | MEDIUM | LOW | INFO",
      "attack_class": "BOLA | XSS | SQLi | AUTH_BYPASS | CSRF | RCE",
      "location": "path/to/file.ext:L123",
      "proof_of_concept": "curl -X POST ... or payload",
      "impact": "Concrete impact statement",
      "remediation": "Clear patch instructions"
    }
  ]
}
```

### Phase 5: Independent Adversarial Challenge
- Challenge every candidate finding:
  - Is the parameter reachable from an untrusted source?
  - Does the framework/engine sanitize or escape this implicitly?
  - Can an attacker bypass the auth check in a real-world scenario?
- Discard non-exploitable theories and false positives.

### Phase 6: Final Reporting & Ranked Remediation Plan
Deliver an actionable executive report categorized by CVSS severity with verified code fixes.

