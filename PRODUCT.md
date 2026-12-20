# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Small teams (support, sales, operations, schools, agencies) who share addresses like
`support@` and `sales@` and need several people working the same mail. Within a team:
admins who run the install, managers who run specific shared mailboxes, and users who work
their personal mailbox plus the shared ones they belong to. Used during the workday, mostly
on laptops, sometimes on phones.

## Product Purpose

Wren is open-source, self-hosted team webmail. It gives a team shared mailboxes with
per-member Read / Send as / Manage permissions, lets people send as any mailbox they are
allowed to, records who sent what in an audit log, and works with any SMTP provider or
Resend. Success: a team can run its shared addresses from one place without sharing
passwords or losing track of who replied.

## Positioning

Small, fast and dead simple to host (Cloudflare Workers or one Docker container), with
team features (shared mailboxes, roles, send-as with attribution, audit log) that personal
webmail clients lack, and no vendor lock-in on the mail provider.

## Operating Context

Daily triage of inboxes: reading, starring, moving, replying (often as a shared mailbox),
and checking who already answered. Admins occasionally configure providers, inbound
sources, users, shared mailboxes and domains; managers manage members and signatures.

## Capabilities and Constraints

- Personal and shared mailboxes; system folders (Inbox, Starred, Sent, Drafts, Spam,
  Trash) and custom folders; search; threading; attachments.
- Roles: admin, manager, user. Permissions are enforced on the server; the UI only hides.
- Outbound: Resend or SMTP. Inbound: Resend webhooks, Cloudflare Email Routing, IMAP.
- HTML email is sanitized and sandboxed; remote images are blocked until the user loads them.
- Plain-text compose with per-mailbox signatures; "User (Mailbox)" sender names optional.
- Web app: React + Vite + Tailwind; strict Content-Security-Policy (no inline scripts).
- Undecided: OIDC/SSO sign-in, rich-text compose, email invites.

## Brand Commitments

- Name: Wren (wordmark lowercase "wren").
- Logo: a scalloped soft-green badge (#BEF0CA) with a rounded dark-green "W" stroke
  (#0C5129); dark variant: dark-green badge (#1F6B3C) with a mint W. Assets: light/dark
  lockups, standalone icon, and a social banner (mint-grey ground with pink, yellow and
  lavender soft shapes). Source files in `public/brand/`.
- The user pinned the visual direction: a Pixel-inspired Material 3 look; follows the
  system light/dark setting with a manual override; the logo's green is the only accent
  palette; the logo's scallop shape appears on accents (logo, compose, empty states) and
  on avatars.

## Evidence on Hand

No customers, testimonials, benchmarks or press. Demo content comes from the dev seed
script and is illustrative only.

## Product Principles

1. Team clarity first: always show which mailbox you are in, who sent what, and what you
   are allowed to do.
2. Familiar over novel on working screens: people should know where everything is.
3. Secure by default, explained plainly (blocked images, permission errors, setup token).
4. Small and fast: no feature that makes hosting harder.

## Accessibility & Inclusion

WCAG 2.2 AA contrast in both themes, full keyboard use, visible focus, respects reduced
motion.
