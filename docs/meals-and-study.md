# Weekly meals and study planning

The new features use the existing account settings, calendar, task and year planner tables. No additional schema migration is needed on a current Leadora installation. No sample meals or events are added to user accounts.

## Plan meals

Open **Meal planner** from the sidebar, or **More → Meal planner** on a phone. Choose a week and number of servings. Check pantry ingredients when you have enough of them for the week. Select appliances and any ingredients to avoid. Use **Only use what I have** to leave unmatched slots open. Otherwise the planner favors pantry matches and puts missing items on the list.

Choose **Plan my week** to fill breakfast, lunch and dinner. Select a dish to see the recipe, favorite it, remove it or swap it. Pin meals you want to keep when replanning. A pin that conflicts with new filters is replaced. Replanning changes the selected week immediately. Prep times are estimates. Check sauce and seasoning labels directly for allergens.

The grocery list combines recipe amounts by ingredient, scales with servings and lets you add extras. Mark off what you already picked up. **Copy list** works without an API key. **Send to Instacart** sends only unchecked names, quantities and units to create a shopping list. Review matches, package sizes, substitutions and pricing on Instacart. Leadora never places orders.

For direct transfer, set the server environment variable `INSTACART_API_KEY` to an approved production key for the [Instacart Developer Platform](https://docs.instacart.com/developer_platform_api/api/products/create_shopping_list_page/) and redeploy. Leave it unset for manual shopping. It is a deployment credential shared by signed-in users. Check provider quotas before opening access broadly.

## Bring Canvas assignments over through Notion

1. Continue using [Notion Assignment Import](https://github.com/JamesNZL/notion-assignment-import) to export assignments from Canvas to Notion.
2. Open **2027 Planner → Academics → Notion**. The private assignment table loads automatically. Search by title or course, filter by course or completion, or use **To import** to see pending changes. Use the **Notion** and **Canvas** links to open the original pages.
3. Check due dates in your local time zone. **Due** takes priority over **Date Span**. If Due is empty and a full range exists, Leadora uses the end of the range. Numeric dates use month/day/year.
4. Choose which visible rows to save and select **Import**. New work starts selected. Importing open work also books available study time on both calendars. You still choose whether to accept a changed title or course. Leadora stores the assignment and its linked task together. **Calendar** on a linked row shows the saved deadline in the planner. The main calendar shows open tasks. Completed work stays visible under **Assignments → Done** and on the planner calendar.
5. **View assignments** includes completed work. Under **Courses**, Leadora uses the course label provided by Notion, reuses a matching course where possible and creates missing ones. If the source contains only a code, you can edit the course name in Leadora.

### Automatic two-way status sync

For an existing connection, open the [Notion developer portal](https://app.notion.com/developers/connections), select the connection, and go to **Configuration → Capabilities**. Keep **Read content** enabled, turn on **Update content** and save. The connection needs edit access to the assignment database. You can keep the same token and data source ID. Leadora only [updates the mapped status](https://developers.notion.com/reference/patch-page). No permission to insert new content is needed.

Change a linked assignment from Tasks, Calendar, the planner, or the status picker under **Academics → Notion**. Leadora saves the change locally and queues it for Notion. While a signed-in Leadora tab is visible, it checks on edits, when you return or reconnect, and about every 25 seconds. If you close Leadora, checks resume when you reopen it. Other devices pick up changes through the existing calendar and task refresh.

| Notion | Leadora |
| --- | --- |
| To Do | To Do |
| Doing | In Progress |
| Missed | To Do, overdue after the deadline |
| Done | Done |

Use the linked row’s status picker to mark a task **Missed** explicitly. An overdue date alone never writes Missed to Notion. Other status labels follow their Notion groups. Leadora uses existing Status or Select options. If the database has a dedicated Done or Completed checkbox, it takes precedence and represents completion only. Use a Status property without a competing completion checkbox for all four states.

If Notion denies a write, the task stays saved in Leadora and retries automatically. If you change the same status in both apps between checks, Leadora keeps the Notion status and warns you. You can then choose another status. Only items already linked by page ID in the configured data source can be updated. Refresh can still fill in missing courses. New assignments, title changes and conflicting deadlines require review. Leadora never deletes work that disappears from Notion.

An unfinished task becomes **Overdue** after its due time, or after the end of the local day for a date without a time. It stays in its column on the original date and also appears on today’s board. Completing it clears the label. A refresh with unchanged Notion status preserves local board moves. When upgrading older imports, the first refresh keeps local checkmarks for To Do assignments and corrects Doing and Missed assignments.

### Manual preview

Choose **Match columns** for alternate fields or **Choose Notion CSV** to use an unzipped export. A preview does not send edits to Notion. Automatic checks continue for assignments already linked to the live database. Only selected changes are saved. Points are shown for reference. If the source only shows titles, verify that the connection can read the original assignments data source. The database can stay private.

The API matches by Notion page ID. CSV updates need a stable Canvas URL. Without either, same-name same-day matches are skipped unless the courses are known to differ. If a due date changed and no stable ID is available, edit the original in Leadora or deselect the proposed duplicate. CSV previews run locally. Use an unzipped file with column headings under 3 MB and a maximum of 1,500 rows.

### Connect one account

1. Create a private [Notion connection](https://developers.notion.com/) with Read content and Update content access and share only the assignments database with it. Use a dedicated source, since the [query endpoint](https://developers.notion.com/reference/query-a-data-source) reads all rows, including those hidden by a view.
2. In the database settings use **Manage data sources** to copy the data source ID. A database URL or view ID will not work.
3. While signed in to the intended Leadora account, click **Refresh from Notion** before setup to see your Leadora user ID.
4. Set the following server-only environment variables on the intended deployment and redeploy. Keep all tokens out of Git, client bundles and chat. Use separate test credentials and a test database if enabling an integration on a preview.

| Variable | Value |
| --- | --- |
| `NOTION_OWNER_USER_ID` | Exact internal Leadora user ID from step 3 |
| `NOTION_DATA_SOURCE_ID` | Assignment data source ID |
| `NOTION_TOKEN` | Internal connection token with read and update access |

The server reads the data source schema and explicitly requests the supported fields on each query page. [Notion API version 2026-12-01](https://developers.notion.com/guides/get-started/upgrade-guide-2026-12-01) otherwise returns just the title. Only the matching Leadora user can query that source. Other accounts can import their own CSV. Remove the variables and revoke the connection in Notion to disconnect. Imported items remain in Leadora.

## Schedule study sessions

### Automatic sessions for Notion

1. Set your available days and hours, session length and daily limit under **Academics → Study**. The defaults are 5 to 9 pm, 45 minutes and at most two sessions per day.
2. Under **Academics → Notion**, select the assignments and choose **Import**. The same scheduling works for a Notion CSV. There is no second Schedule step. Leadora plans the week leading up to each deadline, even when it is outside the week on screen.
3. Look in **Calendar**, the planner calendar or **Study → Already scheduled** for the relevant week. Upcoming automatic sessions are identified under Study. The import message reports how many sessions were booked and how many could not fit.

Assignments aim for Start and Finish two and one days before the deadline. Tests, quizzes and exams aim for Recall, Practice and Review six, three and one days before. Leadora skips unavailable times and keeps a ten-minute gap around commitments. For work due today, it can fit a final session before the deadline. If there is no room, you can adjust your availability and use Study to add sessions manually.

| Change | Calendar effect |
| --- | --- |
| Move a linked deadline in Leadora | Replan remaining automatic sessions immediately. Leadora does not write due dates to Notion. |
| Move a linked deadline in Notion | On the next automatic check, update the saved deadline and its future sessions when the Leadora date still matches the last import. |
| Mark Done in either app | Clear future automatic sessions for that assignment. Keep past and in-progress sessions, manual bookings and unrelated events. |
| Reopen work | Book remaining stages where possible, using your current hours. |

Previously linked Notion assignments with matching dates join automatic scheduling on the next check. When dates disagree, review the saved date in **Academics → Notion** and import the change only if you want the Notion date. Blank dates and custom date mappings do not silently replace deadlines. CSV files have no live connection. Changing the availability settings alone does not move existing bookings.

### Syllabi, class reviews and manual sessions

Upload a syllabus under **Academics → Syllabi**, review extracted dates and select which assignments to save. Scans may need manual entry. Add class meetings with their times in Calendar or **Academics → Study → Add class time**. Use **Add test** with a title containing test, quiz, exam, midterm or final and enter the date and time. A timed deadline with no end time reserves an hour. Use a calendar event with start and end times for a longer exam.

In **Study**, select the first day of a seven-day window, available days, free hours, session duration and daily cap. Review proposals, uncheck any you want to skip and choose **Schedule**. Proposals include practice before tests, assignment work and class reviews. They leave ten minutes around timed commitments and skip past slots. These manually accepted calendar events stay where you put them, even if an assignment is completed or rescheduled.

## Regression checks

Use Node 24 and run `npm test`, `npm run lint`, and `npm run build`. Run tests with `TZ=America/New_York` and `TZ=Asia/Tokyo` when changing dates.

On an isolated database, sign in to the same account twice. Create a meal plan, pin and swap a dish, add and check groceries and reopen it. Import a two-row CSV twice and confirm only two tasks appear. Add a timed class and overnight duty, then preview and accept study blocks. Reopen Study and check that accepted stages are not proposed again. Verify a second account has its own empty planner.
