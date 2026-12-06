# Contributing to Buy Me a Tofu

Thanks for helping! Contributions of every size are welcome, and first-time contributors especially. Fixing a typo or a translation counts.

## Good first contributions

- **Translations.** Improve the strings in `src/messages/<lang>.json`. Native speakers are very welcome (see [docs/I18N.md](docs/I18N.md)).
- **Accessibility.** Fix anything that's hard to use with a keyboard or screen reader.
- **Docs.** Clarify setup steps that confused you.
- Look for issues labelled `good first issue`.

## Development setup

Follow the Quick start in the [README](README.md). Before you open a PR:

```bash
npm run check          # lint + typecheck + unit tests
npm run build && npm run test:e2e
```

If you changed SQL, also run `npm run test:sql` against a throwaway Postgres (Docker: `docker run -e POSTGRES_PASSWORD=pg -p 5432:5432 postgres:16`).

## Guidelines

- **No hard-coded UI text.** Add new strings to `src/messages/en.json` and use `useTranslations` / `getTranslations`. Other languages fall back to English automatically.
- **Server first.** Prefer Server Components and Server Actions. Keep client components small.
- **Validate on the server.** Every input goes through a `zod` schema in `src/lib/validation.ts`.
- **Database changes** go in a **new** migration file (`supabase/migrations/YYYYMMDDHHMMSS_name.sql`). Never edit an old one. Enable RLS on new tables and add tests to `supabase/tests/`.
- **Money** is integer paise. Never use floats for amounts.
- **Payments** must never trust the browser. Any change to `src/lib/payments/` needs unit tests.
- **Accessibility.** Use labels, visible focus, sufficient contrast and touch targets of at least 24×24 px.
- **Dependencies.** Avoid adding heavy libraries. Explain why in the PR if you add one.
- **Secrets.** Never commit secrets, keys or real user data.

## Commit and PR

- Keep PRs focused and fill in the PR template.
- Use clear commit messages (e.g. `fix(payments): reject amount mismatch on capture`).
- Security-sensitive changes (auth, payments, RLS, CSP) need a maintainer review.

## Reporting bugs and security issues

Report bugs with the issue templates. **Do not** open public issues for vulnerabilities. Follow [SECURITY.md](SECURITY.md) instead.

By contributing you agree that your contributions are licensed under the MIT License, and you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
