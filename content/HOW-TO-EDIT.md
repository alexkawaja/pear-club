# How to update the PEAR Society website

Most of what changes during the year lives in `content/princeton/`.
You never need to open the HTML, CSS, or JavaScript files.

| To change…                          | Edit this file                                  |
| ----------------------------------- | ----------------------------------------------- |
| Speakers, talk dates, recordings    | `content/princeton/speakers.md`                 |
| Meeting log                         | `content/princeton/meetings.md`                 |
| Reflection categories               | `content/princeton/categories.md`               |
| Encounter videos added by hand      | `content/princeton/encounters.md`               |
| Officers and their "about me"       | `content/princeton/officers.md`                 |
| Mailing list, YouTube, Instagram    | `content/princeton/settings.md`                 |

Three things arrive through the website itself instead, and go to the officers by email:

- **Talk registrations.** Visitors click **Register to attend**, enter their name and email, and you reply with the Zoom link.
- **Reflections.** Members upload their piece as a PDF on the site. You approve each one from the email, and it goes live on its own.
- **Encounter videos.** Visitors upload a video on the Anomalous Encounters page. You approve it from the email or the Encounters tab, and it goes live on its own.

They need a one-time setup: see [`backend/SETUP.md`](../backend/SETUP.md). Until that's done, the forms tell visitors to email `cvaksman@princeton.edu` instead.

**Everything in `/content` is public.** Never paste a Zoom link, a phone number, or anyone's private information into these files.

---

## The one format to know

Every content file works the same way:

```
## Heading of the entry
date: 2026-10-09
another field: value

The text of the entry. Leave a blank line between paragraphs.
```

- A line starting with `##` begins a new entry.
- Directly under it (no blank line) come a few `name: value` lines called fields.
- Then one blank line, then the text.
- Dates are always written year-month-day: `2026-10-09`.
- Text can use a little formatting: `*italics*`, `**bold**`, `[link text](https://example.com)`, a line starting with `>` for a quote, `-` for a bulleted list, and `###` for a subheading inside a long piece.
- Anything between `<!--` and `-->` is a note for editors. The site ignores it. Each file starts with instructions and a template to copy inside one of these notes.
- Add `hidden: yes` to any entry to take it off the site without deleting it.

The site sorts everything by date, so the order of entries in a file never breaks anything.

---

## Common tasks

### Add or schedule a speaker

Once a speaker's date and time are set, open `speakers.md` and copy the template at the top of the file. Use `format: Hybrid` for talks in a Princeton classroom that are also on Zoom, or `format: In person` for in-person-only events. The site labels each talk and adjusts the registration wording to match.

```
## Dean Radin
date: 2026-11-10
time: 8:00 PM ET
format: Hybrid
location: Room and building, once you know it
talk: Title of the talk, once you know it

Worked with the U.S. government on Stargate…
```

Talks dated today or later appear under **Upcoming**, on the home page and the Speakers page, each with a **Register to attend** button. Once the date passes, a talk moves to **Past talks** by itself.

### Send people the Zoom link

Each registration arrives as an email from "PEAR Club website" with the person's name, email, and talk. Hit reply and send the Zoom link (for hybrid talks) or the room details. All registrations are also collected in the **Registrations** tab of the club spreadsheet, so you can email everyone for one talk at once.

### After a talk: add the recording

Add the YouTube link to the speaker's block in `speakers.md`:

```
recording: https://www.youtube.com/watch?v=…
```

The Past talks section always links to the full channel, [@PEARSocietyOfficial](https://www.youtube.com/@PEARSocietyOfficial), as well.

### Post a meeting summary

Open `meetings.md` and paste a new entry at the top:

```
## Remote viewing and the Stargate files
date: 2026-10-13
recorded by: Your Name

One paragraph: what we discussed, notable ideas or quotes from members, and anything we concluded together.

> "A line someone said that stuck with the group." (a member)
```

The site numbers meetings automatically and groups them by semester.

### Review a reflection

1. Open the email titled **New reflection to review**. The PDF is attached.
2. Click **Review and approve**, then **Approve and publish** or **Reject**.
3. Approved pieces appear in their category within about two minutes, shown in a PDF viewer on the page.

To fix the title or name first, edit the cell in the **Reflections** tab of the spreadsheet, then approve. To take a published piece down, open its review link again and click **Reject**, or set its Status cell to `Rejected`.

You can still add a piece by hand, for example one sent to you by email. Either paste the text into `content/princeton/reflections/<category>.md`, or link a PDF with a `pdf:` line (a Google Drive link shared as "anyone with the link", or a file uploaded to the site):

```
## Title of the piece
author: Author Name
date: 2026-10-20
pdf: https://drive.google.com/file/d/.../view

An optional short description.
```

### Review an encounter video

Open the email titled **New encounter video to review**, watch the video, then approve or reject it from the review link. Or change its Status cell in the **Encounters** tab of the spreadsheet. Approved videos appear within about two minutes. Google can take a few more minutes to get a new video ready to play.

To take one down, reject it from its review link: this also makes the video private again. Changing the Status cell only removes it from the site.

### Add a reflection category

Open `categories.md` and copy a block:

```
## Dreams
id: dreams

One sentence describing the category.
```

The category appears on the site and in the submission form right away.

### Change officers or an "about me"

Edit `officers.md`. Anything written under an officer's fields becomes their "about me" on the home page, with a **Read the rest** button for long pieces. Add `photo: assets/img/officers/charlie.jpg` (after uploading a square photo to that folder) to replace the initials with a headshot.

---

## Editing on GitHub (no software needed)

1. Open the repository on github.com and click into `content/princeton/`.
2. Open the file, then click the pencil icon (**Edit this file**).
3. Make your change and click **Commit changes**.
4. The live site updates within a minute or two. Refresh to see it.

## If something doesn't show up

- Make sure the fields sit directly under the `##` line, with no blank line between them.
- Make sure there is a blank line between the last field and the text.
- Check the date is written `2026-10-09`, not `10/9/26`.
- If a whole section says "Content didn't load," undo your last change on GitHub (open the file's **History**) and try again.
- If forms say online registration "isn't switched on yet," the `backend:` line in `settings.md` is empty or wrong. See `backend/SETUP.md`.
