# RA board and program files

Open Year > RA duties > Boards & programs. Choose a local JSON file and expand a proposal. Saving a proposal adds its title and description to Notes. To add a calendar entry, check its date and choose Add checked dates. These are independent actions. Preview pictures are local to the open panel. Reopen the file to see them again.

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
