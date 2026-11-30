# Production Email Setup for skorbrd.com

* **Author:** gjoforte
* **Date:** 2026-11-27

## Overview

`scoreboard-web` and `scoreboard-mobile` currently rely on Supabase Auth's default email provider, which caps outbound mail at 2–3 emails per hour and sends from a generic `@supabase.io` address. This feature replaces the default sender with a single free Resend account (`noreply@skorbrd.com` or a sending subdomain) configured as Supabase Custom SMTP for email/password signup confirmations and password resets.

It also adds a free `support@skorbrd.com` inbox using Cloudflare Email Routing to forward incoming mail to a personal Gmail account, paired with Gmail "Send mail as" over Resend SMTP so replies are DKIM-signed. Finally, it stores dark-mode, locale-aware (`en`/`pt`) HTML email templates in `scoreboard-web` and aligns the web/mobile verification flow around `/auth/confirm`.

## Analysis

### 1. DNS & MX Record Collision (Cloudflare Email Routing vs. Resend)
* **Contradiction**: Cloudflare Email Routing requires control of the apex `skorbrd.com` MX records to receive inbound `support@skorbrd.com` mail, while Resend expects an MX record on its verified sending domain for bounce/return-path handling. Putting both on the apex domain causes a DNS MX collision.
* **Resolution**: Separate by DNS hierarchy. Keep apex `skorbrd.com` MX records pointed to Cloudflare Email Routing for inbound support mail, and configure Resend on a dedicated sending subdomain (such as `mail.skorbrd.com` or `send.skorbrd.com`) for Return-Path/MX and SPF, while keeping DKIM-aligned `From:` addresses (`noreply@skorbrd.com` or `noreply@mail.skorbrd.com`).
* **API Key Isolation**: Use two separate Resend API keys—one for Supabase Custom SMTP and one for Gmail "Send mail as"—so rotating or revoking Gmail's key does not take down authentication emails. Start DMARC at `p=none` to verify alignment before enforcing `p=quarantine` or `p=reject`.

### 2. Mobile Deep-Link & Password Recovery Disconnect
* **Contradiction**: `scoreboard-web/app/auth/confirm/page.tsx` verifies `token_hash` in the browser (`supabase.auth.verifyOtp({ type, token_hash })`) and then redirects mobile devices to `scoreboard://auth/callback` or `scoreboard://auth/reset-password` with no query or hash parameters. However, `scoreboard-mobile/src/components/AuthProvider.tsx` only handles deep links containing `?code=` or `#access_token=&refresh_token=`. A bare `scoreboard://auth/reset-password` link leaves the mobile app with no authenticated session to update the password.
* **Resolution**:
  * For **password recovery (`type=recovery`)**, keep the password-reset form on web `/auth/reset-password` even when opened from a mobile device (since `confirm/page.tsx` has already established a web session via `verifyOtp`), then offer an "Open ScoreBoard App" deep link after the password is updated.
  * For **signup confirmation (`type=signup`)**, `confirm/page.tsx` verifies the account on web and shows confirmation with a link back to the app (or signs the user in with their chosen password).
  * Update `scoreboard-mobile/src/components/AuthProvider.tsx` (`emailRedirectTo: "https://skorbrd.com/auth/callback"`) and the hardcoded `scoreboard://auth/callback` button in `confirm/page.tsx` (which currently renders even on `type=recovery`) so web and mobile agree on `/auth/confirm`.
* **Prefetcher Protection**: Using `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=...` instead of `{{ .ConfirmationURL }}` also reduces accidental token consumption by corporate email link scanners, because `confirm/page.tsx` runs `verifyOtp` client-side in React rather than on an initial `GET` request.

### 3. Design Palette & Template Language Mismatch
* **Color Palette**: Issue #48 specifies `#000000` canvas, `#141414` container, `#222222` border, and `#2563EB` buttons. However, `scoreboard-web/DESIGN.md` and `scoreboard-web/app/globals.css` use `#0b0d14` / `#0c1324` surfaces, `#11141c` / `#151b2d` containers, `#4f46e5` primary buttons, and `#eef0f5` / `#dce1fb` text (and `DESIGN.md` avoids pure `#FFFFFF` text and 1px solid borders). The email templates should be aligned with `globals.css` / `DESIGN.md` while keeping email-client fallbacks (`color-scheme: dark`, solid hex backgrounds, table-based buttons).
* **Locale Metadata Gap**: Supabase stores one HTML template per email type and branches via Go template syntax (`{{ if eq .Data.locale "pt" }}...{{ else }}...{{ end }}`). Today, `scoreboard-mobile/src/components/AuthProvider.tsx` only passes `{ display_name }` in `signUp` metadata—not `locale`. Web and mobile `signUp` calls must pass `locale` (`"en"` or `"pt"`) in `options.data` so both signup and subsequent password-reset emails render in the user's language. In addition, `confirm/page.tsx` currently renders hardcoded Portuguese copy (`"Conta Confirmada!"`) and should honor the user's language (e.g., via a `&lang=` query parameter or `useLanguage()`).

### 4. Free-Tier Quota & Anti-Abuse Limits
* **100 Emails/Day Ceiling**: One free Resend account allows 100 emails/day (3,000/month), shared across Supabase Auth emails and manual Gmail "Send mail as" support replies. Without bot protection, automated `signUp` or `resetPasswordForEmail` requests could exhaust the daily quota.
* **Mitigation**: Keep Supabase Auth rate limits (`rate_limit_email_sent`) conservative and consider enabling CAPTCHA (such as Cloudflare Turnstile) on signup/reset forms before opening public registration.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Configure one free Resend account as Supabase Custom SMTP using a DNS setup that avoids colliding with Cloudflare Email Routing.
  * Configure Cloudflare Email Routing (`support@skorbrd.com` → Gmail) and Gmail "Send mail as" over Resend SMTP (with a separate API key).
  * Store version-controlled, dark-mode, `en`/`pt` HTML templates for Confirm Signup and Reset Password in `scoreboard-web` for manual paste into the Supabase Dashboard.
  * Align `/auth/confirm`, `/auth/reset-password`, and `scoreboard-mobile` `AuthProvider.tsx` (`emailRedirectTo` and `locale` metadata) so signup and password reset work end-to-end on both web and mobile.
* **Out-of-Scope Non-Goals:**
  * Magic Link (`signInWithOtp`) and OAuth (`signInWithOAuth`) flows and templates (not implemented in the codebase).
  * Automated CI/CD or Management API syncing of Supabase email templates.
  * Non-auth transactional emails (match/tournament notifications).
  * Multi-account Resend failover (Supabase Custom SMTP supports only one SMTP configuration).

## Alternatives Weighed

* **Two free Resend accounts as automatic fallback**: Rejected by author (2026-11-27). Supabase Custom SMTP only accepts a single SMTP host and credential set, and Resend does not allow verifying the same domain across two accounts without separate subdomains.
* **Bilingual stacked emails (EN + PT in every email)**: Rejected by author (2026-11-27) in favor of rendering a single language dynamically based on user metadata `locale`.
* **Adding a `/auth/callback` route on `scoreboard-web`**: Rejected by author (2026-11-27) in favor of keeping `/auth/confirm` as the single web verification endpoint and aligning `scoreboard-mobile` and Supabase templates to it.
* **Automated Supabase Management API template sync script**: Deferred in favor of storing HTML files in `scoreboard-web` and pasting manually into the Supabase Dashboard, avoiding extra token/CI maintenance for two rarely changing templates.

## Key Decisions & Staging for Next Steps

1. **Resolved — DNS layout**: Use `mail.skorbrd.com` as the Resend sending subdomain (`noreply@mail.skorbrd.com`) so apex `skorbrd.com` MX records remain dedicated to Cloudflare Email Routing (`support@skorbrd.com`).
2. **Resolved — Mobile password recovery**: `confirm/page.tsx` will route mobile `type=recovery` users to web `/auth/reset-password` (where the web session is already active after `verifyOtp`) and then offer an "Open ScoreBoard App" deep link, replacing the broken sessionless `scoreboard://auth/reset-password` redirect.
3. **Resolved — Email color palette**: Align email HTML colors with `scoreboard-web/app/globals.css` and `DESIGN.md` (`#0b0d14`, `#11141c`, `#4f46e5`, `#eef0f5`) rather than the `#000000` / `#2563EB` values in issue #48.
4. **Resolved — `signUp` locale metadata and `confirm/page.tsx` i18n**: Pass `locale` (`"en"` | `"pt"`) in `signUp` `options.data` on both web and mobile, and update `confirm/page.tsx` to honor language rather than hardcoding Portuguese.
