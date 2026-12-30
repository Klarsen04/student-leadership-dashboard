# 2027 Planner

Sign in and choose **2027 Planner** from the sidebar. On a phone, open **More** first. The planner is at `/year`. Your handwritten notebooks stay at `/planner`.

The year planner starts blank. It only shows items created there. Your existing tasks, events, classes and notebook pages stay in their original views.

## Plan a semester

1. Open **Academics → Courses**. Enter a course name, code, term and professor. Choose a color so its due dates stand out.
2. Choose **Class time** on the course card. Enter the first class date and start and end times. Choose **Weekly**, select the meeting days and enter the last date of the semester. You can remove an individual meeting for a holiday.
3. Open **Upload syllabus** and choose the course, or create it in the upload form. Choose a PDF, DOCX, TXT, CSV, JPEG or PNG up to 3 MB.
4. Check each suggestion against the syllabus, correct the title, date or time, and select the rows to add. **Add a row** covers dates the reader missed. Saving with no rows selected stores the file alone.
5. Use **Add assignment** for new deadlines. The notes field can hold page numbers, word counts and submission instructions. Paste the full Canvas URL into the reference field.

The date reader handles U.S. month/day dates, English month names and year-month-day dates. It assumes 2027 when the year is missing. It examines up to 80 PDF pages and returns up to 100 suggestions, one per line. Tables, image scans and wrapped lines may need manual entry. The planner skips repeated imports when the course, title and date already match an assignment. Download originals from **Academics → Syllabi**.

## Plan the rest of the year

- **Calendar → Year** shows all twelve months. Select a month heading or a date. **Week** shows the daily agenda. Use the gear to choose Sunday or Monday as the first day.
- **RA duties** includes duty shifts, rounds, one-on-ones, mentoring and events. An overnight shift needs an end date. Use the official reporting system for confidential resident information.
- **Goals & habits** tracks progress toward a number and lets you check off daily routines. Select a habit name to edit it.
- **Travel** tracks a target in U.S. dollars. Record a deposit with a positive amount and a withdrawal with a negative one. Use **History** to fix a previous entry.
- **Notes** stores lists and reminders. The latest edited note appears on the overview.
- **Search** or Command/Ctrl + K finds plans. The gear opens calendar (.ics) and planner (.json) exports. Save original syllabi separately.

## How records stay connected

Assignments and tasks appear in **Tasks**. Open deadlines also appear on the existing **Calendar**. Classes, events and duty shifts create calendar events. Edits to linked tasks and events appear when the year planner reloads. Removing a due date in Tasks takes the item off the year planner. Deleting a linked plan removes the corresponding task or event. Deleting a syllabus keeps imported assignments.

Planner changes require a connection. If another device has updated a record, reload and review its latest version before trying the change again.

## Development checks

The feature uses the existing NextAuth session and Prisma UserData, Task and Event tables. No new environment variables are needed. The PDF.js module and worker are served from the same origin using the existing build step. Use an isolated development database for testing.

Run the date, recurrence, savings, export and pagination tests on Node 22.18 or newer.

```sh
TZ=America/New_York node --test scripts/year-planner.test.mjs
npm run build
```
