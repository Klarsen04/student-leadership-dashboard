# RA board and program files

Open **Year → RA duties → Boards & programs**. Choose **Upload gallery** and select a Leadora RA JSON file. Wait for **Saved to your account** before leaving the page. Sign in with the same account on another device and open this section to see the pictures, proposals and Canva links. The open panel checks for changes on return to the tab and about every 30 seconds while visible.

- **Moving an older browser copy**. Open the gallery in the browser where you kept it. Choose **Save this gallery to account** once. Existing browser files stay local until you choose to upload them.
- **Add designs from JSON** saves new designs to the same account gallery. Matching is by type and title, ignoring case and extra spaces. Saved versions win, including any Canva links you repaired. Among new matches, the first one in the file wins. Give alternatives distinct titles. Repeating the same upload adds nothing. If the combined gallery exceeds 40 designs or 6 MiB, nothing is added.
- **Manage gallery → Download account backup** saves the current account JSON, including embedded previews and Canva links, to your device. Keep it private. It excludes separate notes, calendar changes and temporary Canva thumbnails.
- **Replace entire gallery on all devices** is under **Manage gallery**. Back up first. Confirm only if you want the file to replace every design and link in your account. A failed upload leaves the last complete gallery in place. If another device saves first, reload the account gallery. Retrying a preview adds only missing designs. To replace everything, discard the preview and use the replacement control again.
- **Device copies** stay independent. On a trusted device you can keep a browser copy under **Manage gallery**. Choose **Preview device copy** then **Add new designs to account** to bring missing items into an existing collection. Forgetting this copy only clears this browser. Removing the account gallery clears it across signed-in devices. Neither action deletes saved notes, events or Canva designs.
- **Save proposal to Notes** saves the title, description and optional Canva link. To schedule a program or reminder, check its date and choose **Add checked dates**. Nothing is scheduled just by uploading a gallery.
- Program events keep the Canva link. Tasks and calendar file exports omit the flyer field. For a previous import without a link, attach the flyer to the saved note or a single matching program. This preserves your text and dates. Open the note or RA entry to change or clear its flyer link.

The whole file, including its embedded previews, is saved privately in the signed-in account, separately from regular planner data. The gallery keeps the imported image as a fallback. Linked programs can also show the current Canva thumbnail. Uploading a replacement does not update existing notes or change previously saved dates.

## Automatic Canva previews

1. Open your saved account gallery and choose **Connect Canva**. Sign in to the Canva account that can open the flyers and approve read-only access. The connection follows your Leadora account across devices.
2. The connection and each flyer link are separate. Check the **flyers linked** count. For **Not linked** or **Short link**, expand the program and select **Choose from Canva**. Review recent designs or search by title, then confirm the exact copy you edited. For an already linked program, open **Change Canva link** to choose another copy. You can also paste the full browser address containing `/design/` and select **Save link**.
3. Check the design title and edit time above the picture. Leadora checks when you open the gallery, return to it, or leave it visible for a minute. **Refresh previews** checks immediately. Canva can take time to regenerate a thumbnail. Editing the same design needs no new import or link. Switching designs updates the gallery across devices and leaves notes, events and local copies alone.
4. If the image is unavailable, check the linked design, use **Reconnect Canva** if prompted or disconnect and connect the account that owns the flyer. Disconnecting removes the connection across devices. The imported images, links and original Canva designs stay intact.

### Connected but still seeing the old picture?

| What you see | What to do |
| --- | --- |
| **Link a Canva design for automatic previews** on an older deployment | Expand the program, open **Link Canva flyer** or **Change Canva link**, paste the address from the open Canva editor and select **Save link**. |
| **Not linked** or **Short link** | Choose the edited design once. Connecting the account alone cannot identify which design belongs to each program. |
| **Canva preview** with the wrong title or edit time | Check whether you edited a copy. Use **Change Canva link → Choose from Canva** to select that copy. |
| **Canva preview** with the correct design | Wait for Canva to save the edit, then select **Refresh previews**. The gallery displays the thumbnail supplied by Canva. |
| **Saved gallery preview** | Check whether the gallery is saved to the account, whether Canva is connected and whether the gallery shows a sync error. |

You can keep the original JSON as a backup. Replacing the gallery with that older file will also replace any links you added since importing it.

### One-time deployment setup

- In the [Canva Developer Portal](https://www.canva.com/developers/), configure a **Canva for your platform** app using user authorization. Enable only `design:meta:read`. Register the exact redirect URL for your deployment, for example `https://leadora.dpdns.org/api/year/canva`. Use the same origin as `NEXTAUTH_URL`. Check [Canva app types and availability](https://www.canva.dev/docs/apps/quickstart/) before distributing the app.
- Set `CANVA_CLIENT_ID` and `CANVA_CLIENT_SECRET` in the hosting provider’s server environment and redeploy. Keep the existing `NEXTAUTH_SECRET` stable. Do not put credentials in the gallery, public environment variables or source control. Without configuration, saved images and links still work.
- The [OAuth flow](https://www.canva.dev/docs/connect/authentication/) uses PKCE and an account-bound, short-lived encrypted cookie. The server stores encrypted credentials in a separate UserData scope. The [Get design API](https://www.canva.dev/docs/connect/api-reference/designs/get-design/) returns temporary thumbnail URLs. These go to the signed-in browser for display and are never written into the gallery. No public sharing, webhooks or database migration are required.

## Flyer links

A Program can include an optional `flyer` field with an HTTPS Canva design URL of up to 1,000 characters. Supported links include Canva design URLs, /d/ links and canva.link short links. Use a private design link and check its sharing permissions. Saving a URL does not change access in Canva.

## Example

```json
{
  "format": "leadora-ra-v1",
  "plans": [
    {
      "type": "Board",
      "title": "Community garden",
      "detail": "Build a paper garden and swap one leaf each week.",
      "dates": [{ "label": "Prepare leaves", "date": "2027-04-06" }]
    },
    {
      "type": "Program",
      "title": "Garden workshop",
      "detail": "Make paper flowers in pairs.",
      "dates": [
        { "program": true, "date": "2027-04-20", "time": "18:00", "end": "19:00" }
      ]
    }
  ]
}
```

Use up to 40 plans per file (6 MiB maximum), 120 characters per title and 2,000 per description. An optional preview is the raw base64 of a JPEG up to 700,000 encoded characters. Set alternate to true for an option and omit dates for an unscheduled idea. Never include resident information.

Each plan accepts up to 12 entries. A task needs a label of up to 70 characters. A program needs start and end times on the same local day. Date matches use the title and day across the loaded schedule, including items visible from Calendar and Tasks. Check for conflicts and similar names before saving. If a date changes, edit the existing item to avoid an extra entry.

## Shopping calculator

Open **Year → RA duties → Boards & programs → Shopping calculator**. Under **Import shopping lists**, choose the original shopping calculator HTML for the full set, a gallery JSON with priced materials, or **Use saved gallery materials** if your gallery includes them. The importer reads the product and list data without running HTML scripts. It accepts HTTPS links to Dollar Tree, Target and Amazon. Prices come from the file and can be edited. No order is placed.

- The displayed list always shows its own totals. Select **Include in budget** for the estimates you want. Use a combined list or its individual lists to avoid counting the same supplies twice. Each row belongs to one list. Record a purchase once and mark reused supplies **Have it** elsewhere.
- The board and program budgets start at $150 and $350. Change either amount and leave the field or press Enter. **After shopping** is the budget minus all purchases in that category minus the remaining cost of included lists. **Have it** costs nothing. **Bought** records spending even on an excluded list. Uncheck a status to put the item back on the shopping list.
- Enter the number of packs and actual unit price. Use **Other costs** for costs outside the item prices. **Only show items left to buy** hides checked and zero-cost rows.
- Wait for **Synced to your account**. Reimporting keeps matching list names and their edits and adds new names. This data is separate from calendar entries, proposals and the gallery backup. The open calculator refreshes on focus and about every 30 seconds while visible. If an update fails, retry before navigating away. If another device changed the same field, discard the pending edits to load the saved version and reapply your change.
