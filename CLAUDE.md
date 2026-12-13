# Notes for agents

- Every piece of user-facing text (interface strings, errors, docs, README, changelog) follows [CONTENT.md](CONTENT.md). It is Polemic's content style; where it says Polemic, read Waypoint.
- The interface follows the Polemic UI kit, as Cursive and Binder do: the editor package's tokens (mauve grays), with ochre as Waypoint's one tint (`src/index.css`): the icon's `#B5841C` for the mark, a darker `#93680F` for text and buttons, 28px rows, sentence case.
- A degree is a folder of Markdown files: on the desktop a folder on disk, in the browser a project of the app `waypoint` in the Scholarkit account. What Waypoint writes is specified in [docs/format.md](docs/format.md). Change the format there first, in the same pull request, and keep older degrees opening: a new version needs a migration.
- The desktop app is open source and has no plan limits on what people make locally. Paid plans add features (syllabus import, the assistant), never caps on degrees, years or courses.
- Waypoint uses the workspace package `packages/editor` (`@scholarkit/editor`) for the shell, the dialogs and the account, as Cursive and Binder do. A change to it is a change to them too: check both apps.
- Every change, feature or bug fix adds its line to the `## X.Y.Z (unreleased)` section at the top of [CHANGELOG.md](CHANGELOG.md), in the same pull request. Changes the reader doesn't see (CI, refactors, tests) get no line.
- Releases are cut from that section by the Waypoint release workflow in Scholarkit; see [docs/releasing.md](docs/releasing.md).
- Waypoint is developed in the Scholarkit monorepo, in `apps/waypoint`, and mirrored to the public `dwarsbit/waypoint-oss` repository (GPL-3.0) on every change. Change it in Scholarkit: the next mirror overwrites changes made in the public repository. Keep it buildable on its own there: it may use the workspace's shared packages, nothing from other apps.
- The workflows in `.github/` run in the public repository, not in Scholarkit: desktop CI and the release builds.
- Before you push: `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` for `@scholarkit/waypoint`, and `pnpm check:rust` when you changed the desktop app.
