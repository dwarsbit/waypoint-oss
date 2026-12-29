<p align="center">
  <img src="assets/app-icon.svg" alt="Waypoint app icon" height="80">
</p>

<h1 align="center">Waypoint</h1>

<p align="center">
  <strong>Plan your courses</strong><br>
  Deadlines, readings and what to review, for all your studies.
</p>

<p align="center">
  <a href="https://github.com/dwarsbit/waypoint-oss/actions/workflows/ci.yml"><img src="https://github.com/dwarsbit/waypoint-oss/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/dwarsbit/waypoint-oss?color=93680F" alt="License"></a>
  <a href="https://github.com/dwarsbit/waypoint-oss/releases"><img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20browser-93680F" alt="Platforms: macOS, Windows, Linux and the browser"></a>
</p>

<p align="center">
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://scholarkit.app/docs/waypoint/">Docs</a> ·
  <a href="https://github.com/dwarsbit/waypoint-oss/releases">Releases</a> ·
  <a href="https://github.com/dwarsbit/binder-oss">Binder</a> ·
  <a href="https://github.com/dwarsbit/polemic-oss">Polemic</a> ·
  <a href="https://github.com/dwarsbit/cursive-oss">Cursive</a>
</p>

<p align="center">
  <img src="assets/readme/today.png" alt="Waypoint's Today view, with Today, Deadlines, Tracker and Audit in the sidebar" width="800">
</p>

Waypoint plans your studies in one place, year by year and course by course,
whether a year has semesters, trimesters or blocks. **Today** shows what is due,
what to read and which lectures are on. **Deadlines** puts the exams,
hand-ins and presentations of every course on one strip of weeks, and
warns you about busy weeks.
**Tracker** keeps the readings, exercises and lectures of each week, and
**Audit** shows the topics of each course with how sure you are of each
one, from your scores and how you rate yourself, so you know what to
review before an exam. **Practice in Primer** opens the topic in
[Primer](https://primer.scholarkit.app), our app for practicing and cards, and
each practice comes back to the Audit as a check. With Plus or Pro, the assistant
also drafts the plan of steps towards a deadline. A reading can be an item in
[Binder](https://github.com/dwarsbit/binder-oss), and the tracker shows how
far you are with it there, both ways.

**Grades** shows your grade in each course so far, what you need on the
rest to pass or reach your goal, and the credits you earned. **Start
writing** makes a Cursive or Polemic document for a hand-in and shows how
many words you wrote, and **Take notes** opens a Cursive page for a
lecture. Paste the calendar link of your learning platform once, and
Waypoint finds your courses in it, adds new deadlines and lectures and marks
the ones that moved. On
the desktop, reminders come the evening before a deadline and before each
lecture; with Plus or Pro, an email every Monday has your week.

**Import a syllabus** fills a course from its guide: a calendar file (.ics)
from your learning platform on every plan, or with Plus or Pro a PDF or a
link to the course page, which the assistant reads. You tick what to add
before anything is added. With Plus or Pro, a calendar feed puts your
deadlines, and your lectures if you like, in Google Calendar, Apple Calendar
or Outlook.

Waypoint is for macOS, Windows and Linux, and for the browser with a free
Scholarkit account. It is open source and one of
[the Scholarkit apps](#the-scholarkit-apps).

On the desktop, a study plan is a folder of Markdown files on your computer
([the format](docs/format.md)), free and without limits. In the browser, it
is kept in your Scholarkit account.

Waypoint is in early development. This build has study plans, their years and
courses, **Today**, **Deadlines**, **Tracker**, **Audit**, syllabus
import, the calendar feed, readings in Binder, drafted plans, grades,
learning platform sync, Start writing, Take notes and reminders.

## The Scholarkit apps

Waypoint is one of eleven open-source apps for students and academics. One free
Scholarkit account keeps your projects together.

| App                                         | What it's for                                                   | Source code                                              |
| ------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| [Binder](https://scholarkit.app/binder)     | Collect, read and understand your sources                       | [binder-oss](https://github.com/dwarsbit/binder-oss)     |
| [Polemic](https://scholarkit.app/polemic)   | Write, compile and revise your paper in LaTeX                   | [polemic-oss](https://github.com/dwarsbit/polemic-oss)   |
| [Cursive](https://scholarkit.app/cursive)   | Turn your notes into talks, tutorials and sites                 | [cursive-oss](https://github.com/dwarsbit/cursive-oss)   |
| [Waypoint](https://scholarkit.app/waypoint) | Plan your courses, keep up and know what to review              | [waypoint-oss](https://github.com/dwarsbit/waypoint-oss) |
| [Primer](https://scholarkit.app/primer)     | Practice for your exams and keep what you learn on cards        | [primer-oss](https://github.com/dwarsbit/primer-oss)     |
| [Rapport](https://scholarkit.app/rapport)   | Turn an interview recording into a checked transcript           | [rapport-oss](https://github.com/dwarsbit/rapport-oss)   |
| [Automata](https://scholarkit.app/automata) | Build and test automata, parse with grammars and draw L-systems | [automata-oss](https://github.com/dwarsbit/automata-oss) |
| [Figure](https://scholarkit.app/figure)     | Draw diagrams for your paper, slides and notes                  | [figure-oss](https://github.com/dwarsbit/figure-oss)     |
| [Logic](https://scholarkit.app/logic)       | Make truth tables and write proofs that are checked as you go   | [logic-oss](https://github.com/dwarsbit/logic-oss)       |
| [Formula](https://scholarkit.app/formula)   | Solve equations, plot functions and check your own steps        | [formula-oss](https://github.com/dwarsbit/formula-oss)   |
| [Chart](https://scholarkit.app/chart)       | Make charts from your data, with the numbers behind them        | [chart-oss](https://github.com/dwarsbit/chart-oss)       |

## Develop

Waypoint is a Tauri app: a React front end in `src/` and a Rust back end in
`src-tauri/`. It uses the shell, dialogs and account of `@scholarkit/editor`
in `packages/editor`, which it shares with Cursive and Binder. The same
front end runs in a browser, with its study plans on the Scholarkit server.

This repository mirrors Waypoint's folder in the Scholarkit monorepo, where
it is developed, and is updated with every change there. Pull requests are
welcome here: an accepted one is applied in Scholarkit and comes back with
the next update. [CONTRIBUTING.md](CONTRIBUTING.md) says how.

### Requirements

- Node.js 26 or later and pnpm
- Rust (stable) with cargo and the
  [Tauri prerequisites](https://tauri.app/start/prerequisites/)

### Run

```bash
pnpm install
pnpm tauri dev    # the desktop app
pnpm dev          # a demo in the browser, at http://localhost:1450
pnpm dev:web      # the browser app as the server serves it, at the root of waypoint.<domain>
```

`pnpm dev:web` needs the Scholarkit API on this computer (`pnpm dev` in
`apps/api`, or set `WAYPOINT_SERVER`), and you sign in on it first.

### Check

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
cd src-tauri && cargo test
```

### Build

```bash
pnpm tauri build  # the desktop app
pnpm build:web    # the browser app, into dist-web
```

### More

- `src/App.tsx`: a degree, with its sidebar and views
- `src/lib/year.ts`: the degree format, read and written, and what Waypoint
  works out from it (weeks, groups, busy weeks)
- `src/lib/tracker.ts`: what Waypoint works out from the tracker: what
  slipped, the day with room, the time left
- `src/lib/store.ts`: where a degree is kept: a folder, the account or the
  demo's browser storage
- `src/components/Web.tsx`: Waypoint in the browser, with its degrees in the
  Scholarkit account
- `src/components/Desktop.tsx`: the desktop app, with its degrees in folders
  (`src-tauri/src/degree.rs`), which signs in to the Scholarkit account
- `docker/web`: the image of the browser build, which Scholarkit's
  **Waypoint web image** workflow pushes to
  `ghcr.io/dwarsbit/scholarkit-waypoint-web`
- `src-tauri`: the desktop app, which signs in to the Scholarkit account
  (`packages/tauri-shared`, with the token in the system's credential store).
  `WAYPOINT_SERVER` sets another server, such as `http://localhost:3000` for
  a server on this computer.
- `src-tauri/tauri.conf.json`: the desktop app's content security policy.
  Scripts come only from the app itself. Images may come from any `https:`
  address, because a page can show an image by its web address, as Markdown
  does; fetching them through the app instead is a change we may make later.
  Styles allow `'unsafe-inline'`, because the editor and its menus set styles
  on elements, which a nonce can't cover.
- [Releasing](docs/releasing.md): how a version is built and published
- [Content style](CONTENT.md): the rules for all public text, from the
  Polemic design system. Change them there first.
- [Interface languages](packages/i18n/README.md): every message goes
  through `t()`; `pnpm i18n` updates the catalogs in `src/locales`

## License

[GPL-3.0](LICENSE)
