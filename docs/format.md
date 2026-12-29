# The degree format

A degree is a folder of Markdown files that Waypoint reads and writes, and
that any other tool can read too: a folder on your computer in the desktop
app, or a project of the app `waypoint` in your Scholarkit account in the
browser. This page says what Waypoint writes and what it reads.

This is version 1 of the format, from Waypoint 0.1. It may still change
before Waypoint 1.0. When it does, Waypoint brings an older degree along the
first time it opens it, and says so.

## A degree

```text
Physics bachelor/
├── degree.md
├── Year 1/
│   ├── year.md
│   ├── Calculus.md
│   ├── Mechanics.md
│   └── Study skills.md
└── Year 2/
    ├── year.md
    └── Quantum mechanics.md
```

- The project's name is the degree's name, such as "Physics bachelor".
- `degree.md` says that the project is a degree, and in which version of
  the format.
- Every folder with a `year.md` is a year of the degree: an academic year
  with its own days and periods. Its other Markdown files are its
  courses, one file each, named after the course. A course holds its
  deadlines, its tracker (readings, exercises and lectures), its topics,
  with how each one went when you checked it, and when you planned to work
  on them.

Waypoint keeps everything it doesn't know as it was written: other files
and folders, other front matter lines, other sections of a course and
other lines of a deadline.

## `degree.md`

```markdown
---
waypoint: 1
calendar: https://canvas.example.edu/feeds/calendars/user_Xb7.ics
calendar skip: "Study association"
study hours: Mon 2 h, Tue 2 h, Wed 2 h, Thu 2 h, Fri 2 h, Sun 1 h
study hours 2027-03-15: Thu 1 h, Sat 1 h
study wishes 2027-03-15: "no reading on Fri", "Essay 2 first"
---

Anything you like: Waypoint keeps it.
```

| Key                         | Value                                                                                                                                                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `waypoint`                  | The format version: `1`.                                                                                                                                                                                                                                                                         |
| `calendar`                  | The calendar link of the learning platform (Brightspace, Canvas, Moodle, Blackboard), `https` or `webcal`. Optional. Waypoint keeps the degree in step with it; see [Learning platform](#learning-platform). The link is private: anyone who has it can read the calendar.                       |
| `calendar skip`             | The platform's names for events that belong to none of the courses, quoted and separated by commas, as answered once. Optional.                                                                                                                                                                  |
| `study hours`               | How long you can study on each day of a normal week, beside lectures, for [the week plan](#week-plan): `Mon`, `Tue`, `Wed`, `Thu`, `Fri`, `Sat` and `Sun` with a time, as `2 h` or `1 h 30 min`, separated by commas. A day that isn't there is free. Optional.                                  |
| `study hours` and a Monday  | The days of the week that starts on that Monday whose hours differ. `0` makes a day free. Optional.                                                                                                                                                                                              |
| `study wishes` and a Monday | What that week's plan keeps to, quoted and separated by commas: `no reading on Fri` keeps work off a day, and `Essay 2 first` puts it before the rest. The work is a kind (`reading`, `exercise`, `lecture`, `step` or `review`) or the name of a course, a deadline or a thing to do. Optional. |
| `study reviews`             | `off` when the week plan makes no time to review weak spots before an exam. Without it, it does.                                                                                                                                                                                                 |

Waypoint drops the hours and wishes of a week a month after it.

## `year.md`

```markdown
---
title: Year 1
starts: 2026-09-01
ends: 2027-07-04
---

## Periods

- Semester 1 · 2026-09-01 to 2027-01-31
- Semester 2 · 2027-02-01 to 2027-07-04

Anything else you like: Waypoint keeps it.
```

| Key      | Value                                              |
| -------- | -------------------------------------------------- |
| `title`  | The year's name. Without it, the folder's name is. |
| `starts` | The year's first day, as `YYYY-MM-DD`.             |
| `ends`   | The year's last day, as `YYYY-MM-DD`.              |

A folder whose `year.md` has no first and last day Waypoint can read
isn't a year.

The `## Periods` section splits the year into semesters, trimesters,
blocks or whatever the university calls them: one line each, with the
period's name, `·`, and its first and last day joined by `to`.
Periods may leave days between them, as for a holiday. A year without
the section isn't split.

Weeks run Monday to Sunday. Week 1 of a year or a period is the week
that holds its first day.

## A course

```markdown
---
title: Cognitive neuroscience
color: violet
periods: Semester 2
grading: 1 to 10
pass: 5.5
goal: 7.5
credits: 6
notes: cursive/9pQr2LmXv4TbK8sWnA1ZcE
---

Anything you like about the course: Waypoint keeps it.

## Deadlines

### Literature review

- Kind: hand-in
- Due: 2027-03-26 17:00
- Weight: 25%
- Grade: 7.8
- Status: in progress
- Length: 2,500 to 3,000 words, APA 7
- Hand in: PDF via the course page
- Document: cursive/3yRk0TqPz8VbX2mLwA9cHd

Your own notes on the deadline: Waypoint keeps them.

#### Plan

- [x] Pick 10 to 15 sources · 2027-03-05
- [x] Read and annotate sources · 2027-03-12
- [ ] Draft sections 1 and 2 · 2 h · 2027-03-16
- [ ] Full draft · 2027-03-23
- [ ] Revise, check references, hand in · 2027-03-26

## Tracker

### Clark (2013), Whatever next?

- Kind: reading
- On: 2027-03-16
- Pages: 12 of 24
- Takes: 40 min
- DOI: 10.1017/S0140525X12000477
- Binder: 3fGq0yB6TnW2dXk9LmPa1Q/0f8fad5b-d9cb-469f-a165-70867728950e · items/Clark 2013.md

### Lecture 7: Predictive coding

- Kind: lecture
- On: 2027-03-16 09:00
- Where: Room C1.12
- Notes page: 2b7c1e04-5f3a-4d8e-9a61-0c2f7d9e8b13 · Lecture 7 Predictive coding.md
- Done: 2027-03-16

## Topics

### Regression assumptions

- Lecture: 5
- For: Midterm exam
- Covers: Linearity, independence, equal variance, normal residuals

#### Checks

- 2027-03-09 · Self · getting there · QQ plot: what counts as bad?
- 2027-03-12 · Problem set 3 · 2 of 5 · Mixed up equal variance and normal residuals

## Week plan

- [x] 2027-03-15 · 20 min · reading · Clark (2013), Whatever next?
- [ ] 2027-03-16 · 1 h · step · Draft sections 1 and 2 · for Literature review
- [ ] 2027-03-18 · 1 h · step · Draft sections 1 and 2 · for Literature review
- [ ] 2027-03-19 · 30 min · review · Regression assumptions
```

The front matter:

| Key                | Value                                                                                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`            | The course's name. Without it, the file's name is.                                                                                                                                                                                                        |
| `color`            | The course's color: `blue`, `violet`, `pink`, `green`, `orange`, `teal`, `red` or `gray`. Without it, or with another value, the course is gray.                                                                                                          |
| `periods`          | The periods of its year the course runs in, by name: one (`Semester 2`), or the first and the last joined by `to` (`Block 1 to Block 3`). Without it, or with a period the year doesn't have, the course runs all year.                                   |
| `grading`          | How its grades are given: `1 to 10`, `percentage`, `letters` (US letters, A+ to F) or `uk classes` (UK marks from 0 to 100, with First, 2:1, 2:2 and Third). Optional. Without it, Waypoint guesses from the grades: `1 to 10` unless they say otherwise. |
| `pass`             | The lowest grade that passes, on its scale. Optional. Without it: 5.5, 50%, D or 40.                                                                                                                                                                      |
| `goal`             | The grade you aim for, on its scale. Optional. A value with a colon is quoted: `goal: "2:1"`.                                                                                                                                                             |
| `credits`          | What the course is worth, such as `6` or `7.5`. Optional.                                                                                                                                                                                                 |
| `notes`            | Its notes, in the Scholarkit account: `cursive/` and the id of the Cursive project with a page for each lecture. Waypoint writes it on the course's first **Take notes**. Optional.                                                                       |
| `platform`         | The learning platform's name for the course, quoted, as its calendar labels its events: `"PSY4012"`. Optional. Waypoint writes it when you say which course a platform's events are for.                                                                  |
| `subject`          | How Practice in Primer asks its questions: `maths`, `physics`, `chemistry`, `biology`, `social`, `economics`, `law`, `humanities` or `general`. Optional. Without it, or with another value, Primer picks it from the degree's and the course's names.    |
| `template`         | The template the course was added from: its address, as `"scholark.it/@a-jansen/cog-neuro"`, or the file's name. Optional. Waypoint writes it, with the next four keys, when a template is added; see [Templates](#templates).                            |
| `template version` | The version of the template the course has, as `5`.                                                                                                                                                                                                       |
| `template course`  | The course's file in the template, as `"2026–27/Cognitive neuroscience.md"`.                                                                                                                                                                              |
| `template periods` | The template's periods that a period of this year stands for, when their names differ, as `"Semester 2 = Block 3"`. Optional.                                                                                                                             |
| `quizzes`          | What the teacher gave in Primer and Waypoint put in the course, comma-separated: `<id> due YYYY-MM-DD HH:MM handed in YYYY-MM-DD answered YYYY-MM-DD`, quoted. Optional. Waypoint writes it; see [Work from a teacher](#work-from-a-teacher).             |
| `template updates` | `off` when the course no longer follows the teacher's changes. Without it, it does.                                                                                                                                                                       |

The file's name is the course's name when the course is made. Renaming
the course in Waypoint changes `title`, not the file's name. Renaming a
period in Waypoint changes the courses that name it.

### Deadlines

Every `###` heading under `## Deadlines` is a deadline, and its text is
the deadline's name. A list of `Key: value` lines follows it, in any
order. Waypoint reads the keys without regard to case and writes them as
in the table.

| Key               | Value                                                                                                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Kind`            | `exam`, `hand-in` or `presentation`. Anything else reads as `hand-in`.                                                                                                              |
| `Due`             | The day, as `YYYY-MM-DD`, and optionally the time, as `HH:MM` in 24 hours. A deadline without a day Waypoint can read is kept, but not shown.                                       |
| `Weight`          | What the deadline counts for, as written: `25%`, `pass or fail`. Optional. A weight with a percentage above zero is graded.                                                         |
| `Grade`           | The grade it got, as written on the course's scale: `7.8`, `82%`, `B+`, `68` or `2:1`. `41 of 50` and `41/50` work on every scale but letters. Optional.                            |
| `Status`          | `not started`, `in progress`, `ready` or `handed in`. Without it, `not started`.                                                                                                    |
| `Length`          | How long the work should be, as written. Optional.                                                                                                                                  |
| `Hand in`         | Where or how it is handed in, as written. Optional.                                                                                                                                 |
| `Document`        | The document it is written in, in the Scholarkit account: `cursive/` or `polemic/` and the project's id. Waypoint writes it on **Start writing** and **Link a document**. Optional. |
| `Calendar`        | The learning platform's event it comes from, by the event's id. Optional. See [Learning platform](#learning-platform).                                                              |
| `Calendar change` | What the platform changed, until it is seen: `new`, `moved from YYYY-MM-DD` (with the time, if it had one), `removed` or `removed, seen`. Optional.                                 |
| `Template`        | The entry's id in the template it comes from, four letters or digits, as `k3f9`. Optional. See [Templates](#templates).                                                             |
| `Template change` | What the teacher changed, until it is seen: as `Calendar change`. Optional.                                                                                                         |

The paragraphs after the list are the deadline's notes.

A `#### Plan` heading under a deadline holds its work-back plan: a task
list, one step a line, with the day it should be done by after `·`, as
`YYYY-MM-DD`. A step without a day is fine. Before the day, a step can say
about how long it takes, as `2 h`. `[x]` marks a step done.

Lines Waypoint doesn't know, under a deadline or in its plan, are kept as
written.

### Tracker

Every `###` heading under `## Tracker` is something to do on a day: a
reading, an exercise or a lecture. Its text is its name. A list of
`Key: value` lines follows it, as for a deadline.

| Key               | Value                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `Kind`            | `reading`, `exercise` or `lecture`. Anything else reads as `reading`.                                                                        |
| `On`              | The day it is planned for, as `YYYY-MM-DD`, and optionally the time, as `HH:MM`. An item without a day Waypoint can read is kept, not shown. |
| `Pages`           | For a reading: pages read `of` pages, as `12 of 24`, or only the pages, as `24`. Optional.                                                   |
| `Questions`       | For an exercise: questions done `of` questions, as `3 of 6`, or only the questions. Optional.                                                |
| `Takes`           | About how long it takes, as `40 min`, `2 h` or `1 h 35 min`. Optional.                                                                       |
| `Where`           | Where a lecture is, as written. Optional.                                                                                                    |
| `Recording`       | For a lecture with a recording: its link, or `yes`. Optional.                                                                                |
| `For`             | The name of a deadline of the same course the item works towards. Optional.                                                                  |
| `DOI`             | For a reading: its DOI, as `10.1017/S0140525X12000477`. Optional. **Add to Binder** looks the reading up by it.                              |
| `ISBN`            | For a reading: its ISBN, when it has no DOI. Optional. **Add to Binder** looks the reading up by it.                                         |
| `Binder`          | For a reading: the Binder item it is, in your Scholarkit account, as `<binder id>/<item id> · <item path>`. Optional.                        |
| `Notes page`      | For a lecture: its page in the course's `notes`, as `<file id> · <page path>`. Waypoint writes it on **Take notes**. Optional.               |
| `Quiz`            | For a teacher's quiz or assignment in Primer: its address. Waypoint writes it; see [Work from a teacher](#work-from-a-teacher). Optional.    |
| `Calendar`        | The learning platform's event it comes from, as for a deadline. Optional.                                                                    |
| `Calendar change` | What the platform changed, as for a deadline. Optional.                                                                                      |
| `Template`        | The entry's id in its template, as for a deadline. Optional.                                                                                 |
| `Template change` | What the teacher changed, as for a deadline. Optional.                                                                                       |
| `Done`            | The day it was done, as `YYYY-MM-DD`. Without it, it isn't done yet.                                                                         |

The paragraphs after the list are the item's notes. Lines Waypoint
doesn't know are kept as written.

`Binder` links a reading to an item of a binder you can open: the
binder's project id, the item's file id in the binder, which stays when
the item is renamed, and the item's path then, which finds it again when
its id changed. Waypoint shows how far you are with it in Binder and opens
it there. It changes nothing in the binder.

`Notes page` links a lecture to its page in the course's notes in
Cursive in the same way: the page's file id, which stays when the page is
renamed, and its path then. **Take notes** makes the page with the
course, the lecture's day and its place among the notes as properties,
and a `##` heading for each topic of the lecture, then opens it in
Cursive. Waypoint reads the page to show your notes on those topics.

### Topics

Every `###` heading under `## Topics` is a topic of the course: what an
exam asks about. Its text is its name. A list of `Key: value` lines
follows it, as for a deadline, and all of them are optional.

| Key        | Value                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| `Lecture`  | The lecture or week it was taught in, as written: `5`, `Week 3`.                                        |
| `For`      | The name of the exam of the same course that covers it. Without it, every exam of the course covers it. |
| `Covers`   | What the topic takes in, as written.                                                                    |
| `Template` | The topic's id in its template, as for a deadline. With `Template change` for what the teacher changed. |

The paragraphs after the list are the topic's notes.

A `#### Checks` heading under a topic holds how the topic went each time
it was checked: one line each, with the day, the source, the result and
an optional note, joined by `·`:

- The day, as `YYYY-MM-DD`.
- The source, as written: `Problem set 3`, `Primer`, `Self`. Checks
  from before Primer say `Quiz me`.
- The result: a score, as `2 of 5`, or how sure you were: `solid`,
  `fairly sure`, `getting there` or `shaky`. A result that is how sure
  you were is a self-rating.
- The note, such as what went wrong.

Waypoint writes the checks oldest first. Lines Waypoint doesn't know,
under a topic or in its checks, are kept as written.

### Week plan

**Plan my week** writes when you work on what the course asks: one line for
each sitting under `## Week plan`, as a task list. The parts of a line are
joined by `·`:

- The day, as `YYYY-MM-DD`.
- How long the sitting is, as `40 min` or `1 h 30 min`.
- What it is: `reading`, `exercise` or `lecture` (a recording to watch) for
  something in the tracker, `step` for a step of a plan, or `review` for a
  topic. For a [thesis](#thesis) also `write` or `revise` for a chapter
  and `meeting` to prepare one.
- Its name. A step has `for` and what it is a step of after it: the name of
  its deadline or chapter, or the day and time of the meeting where it was
  agreed. A meeting's name is its day and time, and `revise · Full draft`
  is for the whole thesis.

`[x]` marks a sitting done. Something can have more than one sitting, and
is done in the tracker or the plan once the last one is ticked. The day in
the tracker stays as it was: a sitting only says when you work on it.
Renaming something in Waypoint renames it here too. Waypoint drops the lines
of something the course no longer has, and those of more than a month ago
when it plans a week. Other lines are kept as written.

### Thesis

A course with a `## Thesis` section that says when it starts is a thesis:
Waypoint plans its chapters back from the day it is handed in.

```markdown
## Thesis

- Starts: 2027-02-01
- Hand in: Thesis
- Supervisor: Dr. Bakker
- Reads in: 7 days
- Kind: own data
- Away: 2027-04-24 to 2027-05-09
- Full draft: 2027-05-28
- Feedback: 2027-06-04
- Revised: 2027-06-11

## Chapters

### Methods

- Phase: research
- Words: 620 of 1800
- Starts: 2027-03-14
- Draft: 2027-04-16
- Feedback: 2027-04-23
- Revised: 2027-04-30
- Document: cursive/3yRk0TqPz8VbX2mLwA9cHd/2b7c1e04-5f3a-4d8e · Methods.md

Your own notes on the chapter: Waypoint keeps them.

#### Plan

- [x] Describe the two questionnaires · 2027-03-11
- [ ] Participants and procedure · 2 h · 2027-03-25

## Meetings

### 2027-03-18 14:00

- Where: Room C3.08

#### To discuss

- [ ] Is a group of 40 people large enough?

#### Agreed

- [ ] Send the analysis plan · 2027-03-25
```

The list under `## Thesis`:

| Key             | Value                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `Starts`        | The day the work starts. Without it, the section is kept as written and the course is no thesis.                                      |
| `Hand in`       | The name of the course's deadline it is handed in for. Without it, or with a name the course doesn't have, the last hand-in is.       |
| `Supervisor`    | Who reads it. Optional.                                                                                                               |
| `Reads in`      | How long the supervisor needs to read something, as `7 days` or `2 weeks`. Without it: 7 days.                                        |
| `Kind`          | `own data` for a thesis with research the chapters are about, or `chapter by chapter`. Without it: `own data`.                        |
| `Words an hour` | How many words you draft in an hour. Optional: without it, Waypoint counts with 250.                                                  |
| `Revise in`     | How long revising takes after feedback. Optional: without it, 7 days.                                                                 |
| `To spare`      | How long before the hand-in everything is ready. Optional: without it, 7 days, or 5% of the whole time when that is less.             |
| `Away`          | Days the supervisor reads nothing, the first and the last joined by `to`. One line for each time.                                     |
| `Full draft`    | The day every chapter is drafted and goes to the supervisor. With `, fixed` after it when you chose the day: planning again keeps it. |
| `Feedback`      | The day the feedback should be back. Absent when there is no time for it.                                                             |
| `Revised`       | The day it is revised.                                                                                                                |
| `Sent`, `Back`  | The days it was really sent and came back.                                                                                            |

Chapters are written in the order you write them, which can differ from
their order in the thesis. `Phase` is `prepare`, `research` or `write` and
says in which part of the time a chapter is written. `Words` is how many
it has of how many it should have. `Starts` is the day to start,
and `Draft`, `Feedback`, `Revised`, `Sent` and `Back` are as in the thesis.
A chapter without `Feedback` goes in with the full draft. `Done` is the day
the chapter was finished. `Document` is the page it is written in: the app
and the id of the project, the file's id after a `/`, and its path. Without
a file it is the whole project. Its `#### Plan` is a deadline's.

A meeting's heading is its day, with its time when it has one. `Where` and
`Notes page` are as for a lecture, and `With` says who it is with when that
isn't the supervisor. `#### To discuss` is what to talk about, ticked once
it was. `#### Agreed` holds tasks, written as the steps of a plan. A
meeting that comes back every two weeks has a heading for each time.

The thesis's milestones, such as the proposal, the green light and the
defense, are ordinary deadlines of the course. Lines Waypoint doesn't know
are kept as written, and in a course without a thesis so are sections named
Chapters and Meetings.

### Internship

A course with an `## Internship` section that says its first and last day
is an internship: it runs on those days, whatever its `periods` are.

```markdown
## Internship

- Where: Donders Institute
- Starts: 2027-02-08
- Ends: 2027-06-25
- Days a week: 4
- Supervisor: Dr. Bakker

Anything you like about the internship: Waypoint keeps it.
```

| Line          | What it is                                           |
| ------------- | ---------------------------------------------------- |
| `Where`       | The company or organization. Optional.               |
| `Starts`      | The first day.                                       |
| `Ends`        | The last day, on or after the first.                 |
| `Days a week` | How many days a week it takes, `1` to `7`. Optional. |
| `Supervisor`  | Who supervises it there. Optional.                   |

Waypoint writes the section after `## Deadlines`, and sets `periods` to the
periods of the year those days touch. Its report, when it has one, is an
ordinary deadline of the course. Lines Waypoint doesn't know and what comes
after the list are kept as written. Without `Starts` and `Ends` the section
is kept as any other section of the course.

A course with a thesis writes these sections after `## Deadlines`. It writes `## Tracker` after `## Deadlines`, and only once it has
an item, `## Topics` after them, only once it has a topic, and
`## Week plan` last, only while something is planned. Other `##` sections
of a course are kept where they are.

## Learning platform

With a `calendar` link in `degree.md`, Waypoint checks the platform's
calendar when it opens and every three hours while it is open, through
the Scholarkit server. Each event goes to a course of the year its day
falls in: the course whose `platform` is one of the event's labels (its
categories, a name in brackets after its title such as `[Philosophy of
mind]`, a code before it such as `PSY4012:`, or a deadline's location),
else the course whose name the event says. An event no course fits is
asked about once.

- A new event is added as a deadline, a reading or a lecture, by what its
  name says, with `Calendar` and `Calendar change: new`.
- An event already in the degree keeps its course, name, notes, plan and
  status. When its day or time changed, they follow the platform, and
  `Calendar change` says where it was. Moved back, the change is gone.
- An event the platform no longer has, from today on, gets
  `Calendar change: removed`. Waypoint never deletes it. Past events are
  left as they are, since platforms drop them.
- **Mark as seen** takes `new` and `moved from` off, and makes `removed`
  into `removed, seen`.
- A deadline or a lecture from an earlier import, with the same name and
  day, is linked to its event instead of added again.

An event of a repeating series has the series' id with the day of the
repeat after it: `lecture-42@moodle/2027-02-08`.

## Templates

A teacher can publish courses or years of a study plan as a template, and a
student adds what they need of it to their own study plan. A template is a
study plan folder with a `template.md` instead of `degree.md`:

```text
Cognitive neuroscience/
├── template.md
└── 2026–27/
    ├── year.md
    └── Cognitive neuroscience.md
```

```markdown
---
template: 1
name: "Cognitive neuroscience"
for: "Students who take PSY3104 in semester 2 of year 2"
by: "@a-jansen"
version: 5
primer: 8c1f2a
---
```

| Key        | Value                                                                   |
| ---------- | ----------------------------------------------------------------------- |
| `template` | The format version of the template: `1`.                                |
| `name`     | What the template is called.                                            |
| `for`      | Who it is for, in the teacher's words. Optional.                        |
| `by`       | Who published it, by username. Optional.                                |
| `version`  | Its version: `1`, and one more each time the teacher publishes changes. |
| `primer`   | The Primer deck that comes with it, by id. Optional.                    |

Its years keep the teacher's `year.md`, with the teacher's days and periods.
Its courses are course files as above, with a `Template` id on every
deadline, item and topic, which the teacher's own course keeps too. A
course may say `elective: <group>` in its front matter: a student picks
which courses of a group to add.

A template leaves out what is the teacher's own: grades, statuses, done
days and ticked steps, checks, `goal`, `notes`, `Document`, `Notes page`,
`Binder`, `Calendar`, `quizzes`, the week plan, the plan of a thesis and the
learning platform link. Pages to read keep
their number, not how far the teacher got. The notes under deadlines,
items and topics are left out unless the teacher includes them.

### Adding one

- Each day moves to the student's calendar: the same week and weekday of
  the period with the same name (or the one the student picks), or of the
  year for a day outside every period. A day past the end of a shorter
  period lands in its last week, and Waypoint asks to check it. A plan's
  steps keep their days before their deadline.
- A course of the same year with the same name, or the same `platform`
  code, can be merged into. A deadline, item or topic of it that has the
  same name, within a week of the same day, keeps everything the student
  wrote: it gets the template's id, the keys it left empty, and a plan if
  it had none. The rest of the template's course is added.
- A year the student hasn't got is made with the template's days.
- Nothing the student wrote is changed or removed.

### Later versions

With `template updates` not `off`, Waypoint checks the template for a newer
version when it opens the study plan, and every three hours while it is
open. Each entry from the template follows what the teacher changed, only
where the student kept what the template had:

- A new entry is added with `Template change: new`. One the student deleted
  doesn't come back.
- A day or time the student didn't change follows the teacher's, with
  `Template change: moved from YYYY-MM-DD`. A plan the student didn't change
  follows too, ticks kept.
- A key such as `Weight`, `Length` or `Covers` takes the new value where the
  student kept the old one.
- An entry the teacher removed stays, with `Template change: removed`.

**Mark as seen** takes `new` and `moved from` off, and makes `removed` into
`removed, seen`, as for the learning platform.

### Work from a teacher

A teacher's class in Primer can follow a course of their template. Waypoint
asks for what those classes were given as often as it checks the template,
with `template updates` not `off`, and puts it in the student's course. With
a student account linked to the Scholarkit account that is in one of the
classes, only that class counts.

- A quiz or an assignment with a due date is an `exercise` in the tracker on
  that day, with its address as `Quiz`, its id as `Template` and
  `Template change: new`. Work without one isn't in the tracker.
- When the teacher moves the due date, work the student kept on that day
  moves too, with `Template change: moved from YYYY-MM-DD`.
- Work the student deleted doesn't come back. Work the teacher took back
  stays, with `Template change: removed`, unless it was done.
- A quiz that was answered is `Done` on that day, and its score is a check of
  its topic: the one with the same `Template` id, else with the same name.
  Each day counts once, and only once the right answers show.
- An assignment is `Done` on the day it was handed in. Its points are a check
  of its topic, on the day the teacher gave it back.

`quizzes` in the front matter keeps the day each of them had, when an
assignment was handed in and when a result was last counted, so Waypoint
knows what the student changed. Work with a due date outside the course's
year is left out.

## What Waypoint works out

Waypoint writes nothing but the files above. What it shows and doesn't
write down it works out each time:

- The year and the period of today, and the week of each.
- Which deadlines are due this week and in the next two.
- Busy weeks: two weeks in a row that hold three graded deadlines or
  more, or one week with two.
- Whether a deadline is behind its plan: a step not done whose day has
  passed.
- What slipped: readings, exercises and recorded lectures not done whose
  day has passed, which Waypoint offers to move to a day with room.
- What today holds, and about how long it takes.
- The work of a week, for its plan: readings and exercises not done, those
  that slipped in the last two weeks, recordings to watch, the steps of a
  deadline's plan due that week (its next step too when it is due in the
  first three days after), and half an hour for each of the five weakest
  spots of an exam in the next two weeks, one a day.
- How long something without `Takes` takes: 3 minutes a page, 15 minutes a
  question, or else an hour. What is already read or made is taken off.
- Which day of the week each of them gets: never more than a day's
  `study hours`, never after its deadline, in sittings of 20 to 90
  minutes. What was planned stays where it is while it fits.
- The days of a thesis, when it is planned: back from the hand-in, a week
  to spare, a week to revise, the time the supervisor needs, and the full
  draft. Preparing gets 30% of the whole time, research 40% and writing up
  30%; chapter by chapter that is 10%, 60% and 30%. The chapters of a part
  share its time by the words they still need, and those of the first two
  parts get their own round of feedback. When there is too little time,
  the time to spare goes first, then the feedback on each chapter, then
  that on the full draft. A draft goes earlier when its feedback would
  come while the supervisor is away.
- A thesis's part of a week: the words left of a chapter, spread evenly up
  to its draft, a quarter of the time it took to write for revising it,
  the steps and agreed tasks due, and half an hour to prepare a meeting.
- How sure you are of a topic: its last three checks, the newest
  counting most. A score of 85% or more is solid, 70% fairly sure, 50%
  getting there, and less is shaky. Whether that went up or down since
  the check before.
- The next exam of a course, the topics it covers and the weak spots
  among them: shaky, getting there or not checked yet.
- A course's grade so far: the average of its grades, each counting for
  its weight, over the weights that have a grade. A UK class written
  without a mark counts as the middle of its band: First 75, 2:1 65, 2:2
  55, Third 45 and Fail 30. US letters count as grade points, A 4.0 to
  F 0.
- What the graded deadlines without a grade need on average to pass the
  course and to reach its goal, or that it is already safe or out of
  reach.
- The credits of a year's passed courses, and their average, weighted by
  credits, once courses with every grade share one scale.
- How far a linked reading is in Binder: inbox, to read, reading,
  processed or set aside. A linked reading done in Waypoint is set to
  processed in Binder (and back to to read when it is ticked off again),
  and one that becomes processed in Binder is done in Waypoint, on the
  day Waypoint sees it.
- How far a deadline's document is: its words, counted as Cursive or
  Polemic counts them, against the most words its `Length` names
  (`2,500 to 3,000 words` reads as 3,000), and when it was last edited.
  A deadline not started is set to in progress once its document has
  words.
- The topics of a lecture: those whose `Lecture` is the number in the
  lecture's name (`Lecture 7: Predictive coding` taught the topics of
  lecture `7`). A topic shows what its lecture's notes page says under a
  `##` heading with the topic's name, or else the start of the page.
