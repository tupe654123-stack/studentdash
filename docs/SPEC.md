# StudentDash — Spec (phase 1 first)

## Goal
One calm screen that answers: what do I have today, where is it, what is due, when is my next exam.

## Non-goals
Replacing Moodle/portal, multi-user, accounts, backend, App Store release (for now).

## Anti-goals (failure even if it works)
Looks like a generic AI template; unclear icons; needs a password; needs paid services; breaks offline.

## Screens
1. **Today** — greeting + date; hero card: next class (time large, course, room, building, countdown);
   rest of today's classes; strip of nearest deadline/exam.
2. **Courses** — colored cards (code, name, room/building, next meeting); tap → course detail (meetings, assignments, exams).
3. **Tasks** — assignments sorted by due date; check toggle; row to open the PDF/Moodle link; overdue state.
4. **Exams** — list with countdown in days; date, time, room.
5. **Settings** — import timetable/exams (JSON), Moodle iCal URL (local only), theme, "add to calendar".
Navigation: floating pill, 4 items (Today, Courses, Tasks, Exams), icon + Hebrew label always.
A sync orb button (phase 2/3) opens an overlay with the orb and 3 steps.

## Data model (TypeScript)
```ts
type Building = "A" | "B" | "C";
interface Course { id: string; code: string; name: string; color: string; }
interface ClassMeeting {
  courseId: string; weekday: 0|1|2|3|4|5|6; // 0 = Sunday
  start: string; end: string;               // "HH:mm"
  room: string; building: Building;
}
interface Semester { start: string; end: string; } // ISO dates; meetings repeat weekly within
interface Exam { id: string; courseId: string; date: string; start?: string; room?: string; building?: Building; moed?: "A"|"B"; }
interface Assignment {
  id: string; courseId: string; title: string; due: string; // ISO datetime
  done: boolean; url?: string; pdfUrl?: string; source: "manual" | "ical";
}
```

## Data sources
- Timetable + exams: `data/seed.json` supplied by the user (see `data/seed.example.json`, labeled sample data).
- Assignments: manual first; then Moodle "export calendar" iCal URL pasted in Settings (open question: confirm the export exists at the college).
- PDFs: link to the Moodle page/file (opens in logged-in browser view). Direct file download needs a Moodle web-service token — availability unknown, do not assume.

## Open items (need the user)
Exam list; real timetable (courses/days/hours/rooms/buildings/semester dates); whether Moodle offers calendar export (the user checks himself, token never pasted in chat).
