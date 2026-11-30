# Production Email Setup for skorbrd.com

* **Author:** gjoforte
* **Date:** 2026-11-27
* **Status:** Final

## The Problem

`scoreboard-web` and `scoreboard-mobile` currently rely on Supabase Auth's built-in email service, which caps outbound mail at 2–3 emails per hour and sends from a generic `@supabase.io` address. This blocks normal user registration and password recovery in production and hurts user trust.

In addition, three concrete gaps exist between the proposed setup in `fortefolio/scoreboard-web#48` and the current codebase:

1. **Verification route mismatch**: `scoreboard-web/app/auth/confirm/page.tsx` expects `?token_hash=...&type=...` query parameters, while Supabase's default `{{ .ConfirmationURL }}` template link redirects with a hash fragment or PKCE code. Meanwhile, `scoreboard-mobile` passes `emailRedirectTo: "https://skorbrd.com/auth/callback"`, which does not exist on web, and `confirm/page.tsx` redirects mobile password recovery to `scoreboard://auth/reset-password` without passing a session.
2. **DNS MX conflict**: Enabling Cloudflare Email Routing for `support@skorbrd.com` and verifying Resend on the same apex domain (`skorbrd.com`) creates competing MX record requirements.
3. **Design and language mismatch**: Issue #48 specifies English-only templates with `#000000` / `#2563EB` colors, whereas `scoreboard-web` supports both English (`en`) and Portuguese (`pt`) and uses the `globals.css` / `DESIGN.md` palette (`#0b0d14`, `#11141c`, `#4f46e5`, `#eef0f5`). Currently, `scoreboard-mobile` does not pass `locale` in `signUp` metadata, and `confirm/page.tsx` displays hardcoded Portuguese text.

## Overview

This design replaces Supabase's default email sender with a single free Resend account configured as Supabase Custom SMTP on a dedicated sending subdomain (`mail.skorbrd.com`), keeping the apex domain (`skorbrd.com`) free for Cloudflare Email Routing (`support@skorbrd.com` forwarded to Gmail, with Gmail "Send mail as" replying through Gmail's own SMTP).

It also unifies web and mobile email verification around `/auth/confirm`, routes mobile password recovery through web `/auth/reset-password` before returning to the app, and introduces version-controlled, dark-mode, `en`/`pt` HTML email templates in `scoreboard-web` for manual upload to the Supabase Dashboard.

## Goals

* **Reliable outbound auth delivery**: Remove Supabase's 2–3 emails/hour limit by routing signup confirmation and password-reset emails through Resend Custom SMTP (`noreply@mail.skorbrd.com`) within the 100 emails/day (3,000/month) free tier.
* **Conflict-free support inbox**: Receive `support@skorbrd.com` emails in personal Gmail via Cloudflare Email Routing and reply from Gmail using Gmail's own SMTP without consuming Resend's auth quota or colliding with Resend's bounce MX records.
* **Working web and mobile verification**: Ensure signup confirmation and password-reset links work end-to-end on both `scoreboard-web` and `scoreboard-mobile` using `/auth/confirm` and `?token_hash={{ .TokenHash }}&type=...`.
* **Consistent brand and language**: Match the app's dark-mode palette (`#0b0d14`, `#11141c`, `#4f46e5`, `#eef0f5`) and render emails and confirmation pages in the user's selected language (`en` or `pt`).

## Non-Goals

* **Magic Link and OAuth**: `signInWithOtp` and `signInWithOAuth` templates and flows are excluded because neither is implemented in `scoreboard-web` or `scoreboard-mobile`.
* **Automated template sync**: Syncing HTML templates to Supabase via CI/CD or the Management API is excluded; templates will be tracked in `scoreboard-web` and pasted manually into the Supabase Dashboard.
* **Non-auth transactional emails**: Match, tournament, or notification emails from `scoreboard-backend` or `scoreboard-web` are out of scope.
* **Multi-account Resend failover**: Automatic failover across multiple Resend accounts is excluded because Supabase Custom SMTP supports a single SMTP configuration.

## Technical Plan

### 1. Email & DNS Architecture

```mermaid
flowchart TD
  subgraph Outbound["Outbound Auth (Subdomain: mail.skorbrd.com)"]
    App["scoreboard-web / scoreboard-mobile"] -->|"signUp / resetPasswordForEmail (with locale)"| Supa["Supabase Auth (Custom SMTP)"]
    Supa -->|"SMTP:465 (Resend API Key)"| Resend["Resend (mail.skorbrd.com)"]
    Resend -->|"noreply@mail.skorbrd.com"| User["User Inbox"]
    User -->|"Click /auth/confirm?token_hash=...&type=...&lang=..."| Confirm["scoreboard-web /auth/confirm"]
    Confirm -->|"verifyOtp({ type, token_hash })"| Supa
    Confirm -->|"signup (desktop)"| WebHome["Web App (/)"]
    Confirm -->|"signup (mobile)"| MobileApp["scoreboard://auth/callback"]
    Confirm -->|"recovery (desktop & mobile)"| ResetPage["Web /auth/reset-password"]
    ResetPage -->|"After updateUser (mobile)"| MobileHome["scoreboard://"]
  end

  subgraph Support["Support Inbox (Apex: skorbrd.com)"]
    Ext["External Sender"] -->|"support@skorbrd.com (Cloudflare MX)"| CF["Cloudflare Email Routing"]
    CF -->|"Forward"| Gmail["Personal Gmail Inbox"]
    Gmail -->|"Reply via Send mail as (Gmail SMTP)"| Ext
  end
```

* **DNS Separation (`skorbrd.com` vs. `mail.skorbrd.com`)**:
  * **Apex `skorbrd.com`**: Managed by Cloudflare Email Routing. Cloudflare sets the apex `MX` and `TXT` (SPF) records required to receive mail for `support@skorbrd.com` and forward it to personal Gmail.
  * **Subdomain `mail.skorbrd.com`**: Verified in Resend. Resend provisions `DKIM` (`TXT`), `SPF` (`TXT`), and bounce `MX` records on `mail.skorbrd.com` without colliding with Cloudflare Email Routing's apex `MX` records.
  * **DMARC**: Start with `_dmarc.skorbrd.com` at `v=DMARC1; p=none; rua=mailto:support@skorbrd.com` to observe alignment reports before tightening to `p=quarantine` or `p=reject`.
* **Credential Isolation**:
  * **Resend (Auth only)**: Create a single Resend API key with `Sending access` for Supabase Dashboard -> Authentication -> SMTP Settings (`smtp.resend.com`, port `465`, user `resend`, sender `ScoreBoard <noreply@mail.skorbrd.com>`, minimum interval `60` seconds).
  * **Gmail "Send mail as" (Support only)**: Configure `support@skorbrd.com` in Gmail using Gmail's own SMTP (`smtp.gmail.com`, port `465` or `587`, using a Google App Password on the personal Gmail account). This keeps support replies completely independent of Resend's 100/day auth quota and `mail.skorbrd.com` domain verification.
* **Quota Protection**: Keep Supabase Auth email rate limits (`rate_limit_email_sent`) conservative so automated requests cannot exhaust the 100 emails/day free tier.

### 2. Web & Mobile Verification Flow

* **Single Web Verification Endpoint (`/auth/confirm`)**:
  * Supabase email templates will link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&lang={{ if eq .Data.locale "pt" }}pt{{ else }}en{{ end }}` (and `type=recovery` for password resets) instead of `{{ .ConfirmationURL }}`.
  * Because `scoreboard-web/app/auth/confirm/page.tsx` executes `supabase.auth.verifyOtp({ type, token_hash })` client-side in React, headless email link scanners performing `GET` prefetches will not consume the one-time token.
* **Mobile Recovery Fix**:
  * Currently, `confirm/page.tsx` redirects mobile `type=recovery` users to `scoreboard://auth/reset-password` without tokens, leaving `scoreboard-mobile` without a session. Under this plan, `confirm/page.tsx` routes **both** desktop and mobile `type=recovery` users to `/auth/reset-password` (where the web session is already active from `verifyOtp`). After `updateUser({ password })` succeeds, `/auth/reset-password` offers a deep link back to `scoreboard://` on mobile devices.
  * Fix the success-state button in `confirm/page.tsx` so it links to `/auth/reset-password` when `type === "recovery"` rather than hardcoding `scoreboard://auth/callback`.
* **Mobile Redirect Alignment**:
  * Update `scoreboard-mobile/src/components/AuthProvider.tsx` so `signUp` sets `emailRedirectTo: "https://skorbrd.com/auth/confirm"` (matching the existing web route instead of the non-existent `/auth/callback`).
  * Ensure Supabase Dashboard -> Authentication -> URL Configuration sets Site URL to `https://skorbrd.com` and Redirect URLs to include `https://skorbrd.com/auth/confirm` and `https://skorbrd.com/auth/reset-password`.

### 3. Locale-Aware, Brand-Aligned Email Templates

* **Repo Source of Truth**: Store two HTML templates in `scoreboard-web/emails/`:
  * `confirm-signup.html`
  * `reset-password.html`
  These files are version-controlled in git and manually pasted into Supabase Dashboard -> Authentication -> Email Templates.
* **Palette & Email Client Compatibility**:
  * Use `scoreboard-web/app/globals.css` and `scoreboard-web/DESIGN.md` colors (`#0b0d14` outer background, `#11141c` card container, `#4f46e5` primary button, `#eef0f5` primary text, `#9ca3af` secondary text) with `<meta name="color-scheme" content="dark">` and inline styles / table-based button markup for Gmail, Apple Mail, and Outlook compatibility.
* **Language Branching (`en` / `pt`)**:
  * Templates use Supabase Go template conditionals (`{{ if eq .Data.locale "pt" }}...{{ else }}...{{ end }}`) so each email renders in the user's language, defaulting to `en` if `locale` is absent.
  * Pass `locale` (`"en"` or `"pt"`) inside `options.data` in both `scoreboard-web/app/page.tsx` `signUp` and `scoreboard-mobile/src/components/AuthProvider.tsx` `signUp`. Because `resetPasswordForEmail` does not accept `data`, password-reset emails read the `locale` stored in `user_metadata` at signup.
  * Update `scoreboard-web/app/auth/confirm/page.tsx` to read the `&lang=` query parameter (falling back to `useLanguage()`) instead of rendering hardcoded Portuguese text.

## Alternatives Considered

* **Two free Resend accounts as automatic fallback**: Rejected by author: Supabase Custom SMTP only accepts a single SMTP host and credential set, so automatic failover is not supported, and Resend does not allow verifying the same domain across two accounts without separate subdomains.
* **Verifying Resend on the apex domain (`skorbrd.com`)**: Rejected by author: Cloudflare Email Routing requires the apex `skorbrd.com` MX records for `support@skorbrd.com`, which collides with Resend's bounce MX record if both share the apex domain. Using `mail.skorbrd.com` for Resend isolates both services cleanly.
* **Bilingual stacked emails (EN + PT in every email)**: Rejected by author: rendering both languages in every email increases message length and visual clutter; branching on `user_metadata.locale` keeps each email focused in the user's language.
* **Adding a `/auth/callback` route on `scoreboard-web`**: Rejected by author: `scoreboard-web/app/auth/confirm/page.tsx` already handles `token_hash` verification via `verifyOtp`, so aligning `scoreboard-mobile` and Supabase templates to `/auth/confirm` avoids maintaining a duplicate verification route.
* **Deep-linking mobile `type=recovery` to `scoreboard://auth/reset-password`**: Rejected by author: `confirm/page.tsx` consumes the one-time `token_hash` in the browser and redirects without session tokens, leaving `scoreboard-mobile` unable to call `updateUser({ password })`. Completing password reset on web `/auth/reset-password` and then linking back to the app resolves this.
* **Automated Supabase Management API template sync**: Deferred in favor of storing HTML templates in `scoreboard-web/emails/` and pasting them manually into the Supabase Dashboard, avoiding extra CI token and script maintenance for two rarely changing templates.

## Detailed Implementation

Everything required to ship this setup is listed below in execution order, covering repository changes and external service configuration:

1. **Create `scoreboard-web/emails/confirm-signup.html`** (New file)
   * **What & Why**: Version-controlled HTML email template for Supabase's **Confirm signup** slot. Uses `globals.css` / `DESIGN.md` dark-mode palette (`#0b0d14`, `#11141c`, `#4f46e5`, `#eef0f5`), table-based button layout for email clients, Go template branching on `.Data.locale` (`pt` vs. `en`), and links to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&lang={{ if eq .Data.locale "pt" }}pt{{ else }}en{{ end }}` so `confirm/page.tsx` can verify the OTP without prefetcher token consumption.
2. **Create `scoreboard-web/emails/reset-password.html`** (New file)
   * **What & Why**: Version-controlled HTML email template for Supabase's **Reset Password** slot. Matches the same dark-mode palette and `.Data.locale` branching, and links to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&lang={{ if eq .Data.locale "pt" }}pt{{ else }}en{{ end }}`.
3. **Update `scoreboard-web/app/page.tsx`** (Modified)
   * **What & Why**: Pass `locale` (current UI language `"en"` or `"pt"`) inside `options.data` of `supabase.auth.signUp` so both signup confirmation and future password-reset emails render in the user's chosen language.
4. **Update `scoreboard-web/app/page.test.tsx`** (Modified)
   * **What & Why**: Update the `signUp` unit test assertion to expect `locale` in `options.data` so existing test coverage stays green.
5. **Update `scoreboard-web/app/auth/confirm/page.tsx`** (Modified)
   * **What & Why**:
     * Read the `lang` query parameter (falling back to `useLanguage()`) and localize all loading, success, and error strings (`en` and `pt`) instead of hardcoded Portuguese.
     * For `type === "recovery"`, route both desktop and mobile users to `/auth/reset-password` (where the web session is already active after `verifyOtp`) instead of redirecting mobile to `scoreboard://auth/reset-password` without tokens.
     * Fix the success-state CTA button so it points to `/auth/reset-password` on `type === "recovery"` rather than hardcoding `scoreboard://auth/callback`.
6. **Update `scoreboard-web/app/auth/reset-password/page.tsx`** (Modified)
   * **What & Why**: After `updateUser({ password })` succeeds, detect mobile user agents and offer an "Open ScoreBoard App" button (`scoreboard://`) alongside the redirect to `/`, completing the mobile recovery round-trip.
7. **Update `scoreboard-mobile/src/components/AuthProvider.tsx`** (Modified)
   * **What & Why**:
     * Change `signUp` `emailRedirectTo` from `"https://skorbrd.com/auth/callback"` to `"https://skorbrd.com/auth/confirm"` to match the actual web verification route.
     * Pass `locale` (`"en"` or `"pt"`, derived from the mobile app's active locale) inside `signUp` `options.data` so mobile signups also receive localized emails.
8. **Configure Resend (`mail.skorbrd.com`)** (External configuration)
   * **What & Why**: Create one free Resend account, add `mail.skorbrd.com` under Domains, use Cloudflare DNS auto-configuration (or manual records) to provision `DKIM`, `SPF`, and bounce `MX` records on `mail.skorbrd.com`, verify the domain, and generate one `Sending access` API key (`supabase-auth-smtp`) for Supabase Auth only.
9. **Configure Cloudflare DNS & Email Routing (`skorbrd.com`)** (External configuration)
   * **What & Why**: Enable Cloudflare Email Routing on apex `skorbrd.com`, create custom address `support@skorbrd.com` forwarding to the personal Gmail inbox, and add `_dmarc.skorbrd.com` (`v=DMARC1; p=none; rua=mailto:support@skorbrd.com`) to monitor alignment before enforcing stricter policies.
10. **Configure Gmail "Send mail as" (`support@skorbrd.com`)** (External configuration)
    * **What & Why**: In Gmail (`Settings -> Accounts and Import -> Send mail as`), add `support@skorbrd.com` using Gmail's own SMTP (`smtp.gmail.com`, Port `465` SSL/TLS or `587` TLS, Username = personal Gmail address, Password = Google App Password) and complete the verification email routed through Cloudflare. This keeps support replies independent of Resend.
11. **Configure Supabase Dashboard** (External configuration)
    * **What & Why**:
      * **Authentication -> SMTP Settings**: Enable Custom SMTP with sender `ScoreBoard <noreply@mail.skorbrd.com>`, host `smtp.resend.com`, port `465`, username `resend`, password = `supabase-auth-smtp` API key, minimum interval `60` seconds.
      * **Authentication -> URL Configuration**: Set Site URL to `https://skorbrd.com` and Redirect URLs to `https://skorbrd.com/auth/confirm` and `https://skorbrd.com/auth/reset-password`.
      * **Authentication -> Rate Limits**: Keep `rate_limit_email_sent` conservative to stay within the 100 emails/day free tier.
      * **Authentication -> Email Templates**: Paste `confirm-signup.html` into **Confirm signup** and `reset-password.html` into **Reset Password**.
12. **End-to-End Verification** (Manual & header checks)
    * **What & Why**: Test `en` and `pt` signups and password resets on both web and mobile, inspect email headers for `SPF=pass`, `DKIM=pass`, and `DMARC=pass`, and verify inbound/outbound `support@skorbrd.com` mail through Gmail.
