---
name: auth-security-factors
description: Comprehensive guide and implementation patterns for modern security factors like Clerk, Passkeys (WebAuthn), TOTP, Email OTP / Magic Links, OAuth social logins, and Apple Sign-In / iCloud Keychain integrations.
---

# Authentication and Security Factors Implementation Guide

Building a production-grade authentication and security infrastructure—similar to Clerk or Auth0—requires implementing robust primary credentials alongside comprehensive multi-factor and multi-provider security factors.
This skill outlines the necessary architecture, cryptographic patterns, and implementation steps for building manual login systems incorporating advanced security factors (excluding SMS).

## 1. Core Security Factors Architecture

| Security Factor | Protocol / Standard | Primary Use Case | Security Level |
| :--- | :--- | :--- | :--- |
| **Passwords + Argon2id** | RFC 9106 | Primary fallback credential | Moderate (Requires rate limiting & modern hashing) |
| **Passkeys (WebAuthn)** | W3C / FIDO2 | Phishing-resistant passwordless login | Highest (Hardware-backed biometric/PIN) |
| **TOTP (Authenticator Apps)** | RFC 6238 | Standard Multi-Factor Authentication (MFA) | High (Time-based synchronized tokens) |
| **Magic Links / Email OTP** | Cryptographic token delivery | Passwordless recovery, sign-up verification | Medium (Secure inbox delivery; SMS excluded) |
| **OAuth 2.0 / OIDC / Apple** | OAuth 2.0 / OpenID Connect | Social login & Apple Ecosystem trust | High (Delegated identity provider) |

---

## 2. Implementation Playbook for Each Factor

### Factor A: Passkeys / WebAuthn (FIDO2)
Passkeys eliminate passwords entirely by using public-key cryptography. The user's device (TouchID, FaceID, Windows Hello, YubiKey) stores a private key, and your server stores the public key.

* **Registration:** Server generates a cryptographic challenge, client requests biometric confirmation via `navigator.credentials.create()`, and returns the public key and attestation object to be stored in the database.
* **Authentication:** Server issues a challenge, client signs it using `navigator.credentials.get()`, and the server verifies the signature against the stored public key.

### Factor B: TOTP (Time-Based One-Time Passwords)
Used for standard authenticator apps like Google Authenticator, 1Password, or Authy.

* **Secret Generation:** Generate a cryptographically secure random base32 secret (e.g., 20 bytes).
* **Provisioning URI:** Format as `otpauth://totp/AppName:user@email.com?secret=BASE32SECRET&issuer=AppName`. Render this as a QR code.
* **Verification:** Use standard libraries (like `pyotp` in Python or `otplib` in Node.js) with a window drift tolerance (usually $\pm 1$ time step of 30 seconds) to verify 6-digit codes.

### Factor C: Email OTP & Magic Links
Passwordless out-of-band delivery over email (SMS is intentionally excluded).

* **Token Generation:** Use `secrets.token_urlsafe(32)` for Magic Links and cryptographically random 6-digit integers for OTP codes.
* **Storage & Expiration:** Store with a strict TTL (typically 5 to 10 minutes) and associate with the target email.
* **Brute-Force Protection:** Enforce a maximum of 5 failed attempts per OTP before invalidating the code.

### Factor D: Apple Sign-In & iCloud Keychain Sync
Essential for Apple ecosystem parity:

* **Sign in with Apple:** Implement the OIDC authorization code flow. Validate Apple's JSON Web Key Set (JWKS) signature on the returned identity token (`id_token`) to securely trust user claims (email, relay status).
* **Credential Autofill & iCloud Keychain:** Ensure all custom HTML login inputs use correct autocomplete attributes (`autocomplete="username"`, `autocomplete="current-password"`, `autocomplete="webauthn"`) to allow iCloud Keychain and password managers to seamlessly save and autofill credentials.

---

## 3. Session Management & Security Hardening
To match modern identity providers like Clerk:

* **Token Architecture:** Issue short-lived JSON Web Tokens (JWT) for access tokens (e.g., 15 minutes) stored in memory/secure state, and long-lived cryptographically secure opaque tokens for refresh tokens stored in HTTP-only, Secure, SameSite=Strict cookies.
* **Device & Session Tracking:** Maintain a `sessions` table tracking IP addresses, User-Agents, active status, and last active timestamps so users can remotely inspect and revoke sessions across devices (akin to iCloud/Clerk security dashboards).
* **Rate Limiting & Brute-Force Protection:** Implement sliding-window rate limiters on sensitive routes: login endpoints, password reset requests, and OTP/TOTP verification attempts.
