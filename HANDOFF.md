# Handoff: college sync reliability (2 January 2027)

## What was done, and why
1. A second assignment with the same name in the same course ("תרגיל 1") took the row of the submitted one, so it arrived already
   marked as submitted, and the server did not notify about it. Now the deadline tells them apart
   (`matchAssignments` and `collegeAssignments` in `src/domain/collegeCalendar.ts`).
2. A calendar file cut in the middle removed the classes that were missing from it. Now such a file is refused, on the phone and on
   the server (`src/domain/icsImport.ts`, `worker/calendar.ts`).
3. An assignment of a renamed course created a second course, once the classes of that course had ended
   (`src/domain/collegeClasses.ts`).
4. Opening the app without a connection blocked the next try for 10 minutes, and a sync that kept failing was never shown. Now it
   tries again when the connection returns, and after 2 days says since when the calendar was not read
   (`src/hooks/useCalendarSync.ts`, `src/ui/StaleCalendarBanner`, the calendar row in Settings).
5. Events marked `STATUS:CANCELLED` were read as real ones (`src/domain/icsImport.ts`).

## Where it stands
- `npm run lint`, `npm test` (1160 tests) and `npm run build` pass. All tests use invented data, not a real calendar file.
- Not checked: the new note and the screens on a real iPhone.
- No database change and no new secret.

## Where to go on
1. Check on the iPhone after the release: sync, the open assignments, the courses list, and the recovery after airplane mode.
2. Update `docs/ARCHITECTURE.md`, section 11ב, with points 1, 2 and 4.
3. Ideas that are not built: notify when a known deadline moves (today only new assignments are notified); remember deleted
   assignments and exams (today they return at the next sync); skip the download when the calendar has not changed.
