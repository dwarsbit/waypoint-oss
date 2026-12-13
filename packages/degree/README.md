# @scholarkit/degree

A Waypoint degree as files, as [Waypoint's format](../../apps/waypoint/docs/format.md) specifies it, for the apps that read or change one in the browser or on the desktop:

- `@scholarkit/degree/year`: `degree.md`, the years and their periods, and the course files with their deadlines, topics, checks and tracker items. Reading keeps what it doesn't know, so writing a file back changes only what was changed.
- `@scholarkit/degree/tracker`: the tracker's items with their days.
- `@scholarkit/degree/audit`: a topic's confidence from its checks, weak spots, the next exam and the steps to close a gap.
- `@scholarkit/degree/template`: study plan templates: making one from a teacher's courses, moving its days to a student's periods, merging it into a study plan, and bringing later versions along.

Waypoint and Primer use it. The API reads courses on its own (`apps/api/src/waypoint-week.ts`), for the Monday email.
