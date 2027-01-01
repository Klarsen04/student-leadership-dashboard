# RA board and program files

Open **Year → RA duties → Boards & programs**. Choose **Upload gallery** and select a Leadora RA JSON file. Wait for **Saved to your account** before leaving the page. Sign in with the same account on another device and open this section to see the pictures, proposals and Canva links. The open panel checks for changes on return to the tab and about every 30 seconds while visible.

- **Moving an older browser copy**. Open the gallery in the browser where you kept it. Choose **Save this gallery to account** once. Existing browser files stay local until you choose to upload them.
- **Replacing a collection**. Each account has one gallery. After the first import, replacing the gallery asks for confirmation. The new collection replaces the whole file, including any alternatives. Keep your original JSON as a backup. A failed upload leaves the last complete gallery in place. Reload the account gallery before retrying a stale save.
- **Manage gallery**. On a trusted device, optionally keep an independent browser copy. To transfer a different local file, preview the device copy, then choose **Save preview to account**. Forgetting this copy only clears this browser. Removing the account gallery clears it across signed-in devices. Neither action deletes saved notes, events or Canva designs.
- **Save proposal to Notes** saves the title, description and optional Canva link. To schedule a program or reminder, check its date and choose **Add checked dates**. Nothing is scheduled just by uploading a gallery.
- Program events keep the Canva link. Tasks and calendar file exports omit the flyer field. For a previous import without a link, attach the flyer to the saved note or a single matching program. This preserves your text and dates. Open the note or RA entry to change or clear its flyer link.

The whole file, including its embedded previews, is saved privately in the signed-in account, separately from regular planner data. The gallery shows the preview from the file. Open Canva to see later design changes. Use a new gallery file to refresh the preview. Uploading a replacement does not update existing notes or change previously saved dates.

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
