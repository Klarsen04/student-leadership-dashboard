# 2027 Planner

Sign in and choose **2027 Planner** from the sidebar. On a phone, tap **2027** in the bottom bar. The planner is at `/year`. Choose **Notebooks** at `/planner` for handwriting, PDF annotation and drawing. On a phone this is under **More**.

A new account starts blank. If you already use Leadora, dated tasks, events and recurring classes appear in the planner for the year you select. You do not need to enter them again. Handwriting stays in Notebooks.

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

Sign into the same Leadora account on each device. Online, an open schedule checks for changes every 30 seconds while visible. Returning to the tab or reconnecting also triggers a check. Close an editor before checking for a change from another device. If you see a settings conflict, **Use saved** loads the account's copy and **Keep mine** sends the local version.

- **Home** lists today’s classes and events, counts pending tasks including work in progress, and links directly to new tasks, assignments and syllabi.
- **Calendar** has a date picker. **Tasks for …** opens that date’s board. **Open in planner** keeps the date when switching views. Select **Focus** to hide surrounding panels. The export menu uses the current date range and filters. **Copy date link** points to the same day and view in the recipient's own account.
- **Tasks** searches across dates, including unscheduled work. Select a search result to edit it. A due time is optional. Date-only work stays on its selected date. Timed events and deadlines use the viewing device’s local time. A cleared due date takes a task off the calendar until it is scheduled again.
- **Repeating tasks** start on their first due date. Opening Tasks fills in the next seven days. Each repeat has its own completion status. Deleting the original also deletes its repeats.
- **2027 Planner → Calendar** links back to the selected day's schedule and task board. Select a task or meeting created elsewhere to open its original editor. A recurring class opens the class schedule for the whole series.
- **Assignments** appear in Tasks. Complete an assignment once and it drops off Calendar’s open deadlines. Its course, notes and syllabus link stay in the planner. Deleting a linked plan deletes its task or event. Deleting a syllabus keeps the imported assignments.
- **Subcalendars** follow the account. Removing one moves its events and classes to the default calendar, including dates outside the visible week. Individual event deletion is separate.

Calendar and task changes require a connection. Daily board notes, calendars and class settings use an account-specific browser cache and retry unsent changes. Older browser-only notes without a recorded account remain in their original local storage. They are not automatically uploaded to whichever account signs in next. Previously synced records continue to load from the account.

## Development checks

The feature uses the existing NextAuth session and Prisma UserData, Task and Event tables. No new environment variables are needed. The PDF.js module and worker are served from the same origin using the existing build step. Use an isolated development database for testing.

Run the date, recurrence, savings, export and pagination tests on Node 22.18 or newer.

```sh
TZ=America/New_York node --test scripts/*.test.mjs
npm run lint
npx tsc --noEmit
npm run build
```
