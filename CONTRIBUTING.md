# Contributing

1. Node 22, pnpm 12: `pnpm install`, copy `.env.example` to `.env.local`.
2. `pnpm dev`. Before a PR: `pnpm lint && pnpm typecheck && pnpm test`.
3. Add every user-facing string to both `messages/id.json` and `messages/en.json`.
6. PR titles must follow [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, `chore:` ...). PRs are squash-merged and release-please uses the title to build the changelog and version.
4. Never log or store sensitive data in plaintext; see `docs/SPEC.md` section 4.
5. Follow the PR template checklist. Contributions are licensed AGPL-3.0.
6. PR titles must follow [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, `chore:` ...). PRs are squash-merged and release-please uses the title for the changelog and version bump.
