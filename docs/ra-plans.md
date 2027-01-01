# RA board and program files

Open **Year → RA duties → Boards & programs** and choose a Leadora RA plans JSON file. Browse the program flyers and board layouts, then expand a design to read the proposal. Opening the file leaves Notes and Calendar unchanged.

- **Keep gallery on this device** remembers one whole file for this account in this browser. Only use it on a trusted device. To clear that copy, choose **Forget kept file**. Closing the preview hides the current gallery. Neither action removes saved notes or events.
- **Save proposal to Notes** saves the title, description and optional Canva link. To schedule a program or reminder, check its date and choose **Add checked dates**. An undated backup can stay in Notes.
- Program events keep the Canva link. Tasks and calendar file exports omit the flyer field. For a previous import without a link, attach the flyer to the saved note or a single matching program. This preserves your text and dates. Open the note or RA entry to change or clear its flyer link.
- Images stay on your device. Open the same JSON on another device to browse the pictures there. Saved program and note links follow the planner across devices. The gallery shows the preview from the file. Open Canva to see later design changes.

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
