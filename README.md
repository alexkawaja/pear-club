# PEAR Society website

The website for PEAR Society (Princeton Exploration of Anomalous Reality), a student organization at Princeton.

It's a static site with no build step: plain HTML, CSS, and JavaScript, with changing content in simple Markdown files under `content/`. Two forms (talk registration and reflection submission) talk to a small, free Google Apps Script backend that emails the officers. Any static host works.

**Officers updating content:** see [`content/HOW-TO-EDIT.md`](content/HOW-TO-EDIT.md).
**Setting up the forms:** see [`backend/SETUP.md`](backend/SETUP.md).

## Pages

| Page | File | Content from |
| --- | --- | --- |
| Home | `index.html` | Upcoming talks from `speakers.md`; officers and about-me from `officers.md` |
| Speakers | `speakers.html` | `speakers.md`, sorted into upcoming and past by date |
| Meeting Log | `log.html` | `meetings.md` |
| Reflections | `reflections.html`, `reflections.html?topic=<id>` | `categories.md`, `reflections/<id>.md`, plus approved submissions from the backend |
| Submit a reflection | `submit.html` | PDF upload form; posts to the backend |
| Anomalous Encounters | `encounters.html` | `encounters.md`, plus approved videos from the backend |
| Share an encounter | `submit-encounter.html` | Video upload form; posts to the backend in 5 MB pieces |
| History | `history.html` | The original PEAR Lab, plus the coin-flip experiment |

## Project layout

```
index.html speakers.html log.html reflections.html submit.html history.html
assets/
  css/site.css          all styles; color and type tokens at the top
  js/site.js            header, footer, theme toggle, shared helpers (loads first, not deferred)
  js/content.js         data layer: Markdown content, form submissions, approved reflections
  js/markdown.js        small Markdown renderer that escapes all HTML
  js/forms.js           Register to attend dialog and the reflection form
  js/home.js speakers.js log.js reflections.js reg.js   one script per page
  img/                  logo, header mark, favicons
content/
  HOW-TO-EDIT.md        guide for officers
  princeton/            one folder per chapter
backend/
  Code.gs, Review.html  Google Apps Script backend (copied into Apps Script, not served)
  SETUP.md              step-by-step setup
tools/artifact-preview/ packs the site into one page for sharing as a Claude preview
.nojekyll               tells GitHub Pages to serve the .md files as-is
```

## Run it locally

The pages load content with `fetch`, which browsers block on `file://` URLs, so use a local server:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

**Netlify (the club's host).** `netlify.toml` tells Netlify there's no build step and to publish this folder as-is.

- *From GitHub (recommended):* put this folder in a GitHub repository, then in Netlify choose **Add new site → Import an existing project → GitHub** and pick the repository. Every commit, including content edits made on github.com, redeploys the site in about a minute.
- *Drag and drop:* sign in to Netlify and drag this folder onto https://app.netlify.com/drop. To update, drag the folder again onto the site's **Deploys** page.

Custom domain: **Domain management → Add a domain**, then either switch the domain's nameservers to Netlify DNS, or at your registrar point `@` to `75.2.60.5` (A record) or `apex-loadbalancer.netlify.com` (ALIAS), and `www` to `<site-name>.netlify.app` (CNAME). Netlify issues the HTTPS certificate automatically.

**GitHub Pages also works.** In the repository, go to **Settings → Pages** and deploy from `main` at `/ (root)`. Keep the `.nojekyll` file: without it, GitHub Pages converts the Markdown content files to HTML and the site can't read them.

The live domain is https://www.pearsociety.org. If it changes, update the `og:image` tags in each page and `SITE_URL` in `backend/Code.gs`.

## How the forms work

```
Register to attend ──POST──▶ Apps Script ──▶ Registrations sheet + email to officers (reply with Zoom link)
Submit a reflection ─POST──▶ Apps Script ──▶ PDF saved privately in Drive + Reflections sheet (Pending) + email with PDF and review link
Share an encounter ──POST──▶ Apps Script ──▶ Drive resumable upload (private) + Encounters sheet (Pending) + email with review link
Officer clicks Approve ─────▶ Status = Approved, PDF shared "anyone with the link"
Reflections page ────GET───▶ Apps Script ──▶ approved pieces (no emails or tokens) merged with Markdown ones
```

- The backend address is the `backend:` line in `content/princeton/settings.md`. If it's blank, both forms fall back to "email us at…", so nothing breaks before setup.
- Requests use a plain-text body so the browser doesn't send a CORS preflight, which Apps Script can't answer.
- Review links carry a random token, and approving takes a second click on the review page, so email link scanners can't approve anything.
- Submitted text is stored with formula characters neutralised, and the site renders it through `markdown.js`, which escapes HTML.
- Approved reflections are cached by the backend for two minutes. If the backend is slow or down, the Reflections page still shows the Markdown pieces.

## How content works

Every file in `content/<chapter>/` uses the same format, parsed by `assets/js/content.js`:

```
## Entry title
field: value

Body in Markdown.
```

Lines before the first `##` are file-level settings (used by `settings.md`). HTML comments are ignored, which is where each file keeps its editing instructions and template. Field names are case-insensitive, and spaces become underscores (`recorded by` → `recorded_by`).

- Speakers are sorted by date against today's date in Princeton (America/New_York): today or later is upcoming, earlier is past. Entries without a date aren't shown.
- `hidden: yes` or `draft: yes` removes an entry from the site. `example: yes` shows an "Example" badge.
- Content files are fetched with `cache: 'no-cache'`, so edits show up on the next page load.

**Scripts are ASCII-only.** Typographic characters in the JavaScript are written as `\u` escapes so the files load correctly even from hosts that don't declare a character set.

## Design

- **Palettes:** Night (default) and Archive (light), both drawn from the emblem. Tokens live at the top of `site.css`; the header toggle remembers each visitor's choice.
- **Type:** Gloock for display, Newsreader for reading, IBM Plex Mono for labels and data.
- **Sigils:** the geometric emblems on category cards and page headers are generated from each name in `site.js`.
- **The experiment:** `history.html` runs a plain-language version of PEAR's random event generator: 200,000 digital coin flips from `crypto.getRandomValues`, plotted against the range ordinary luck covers 95% of the time.

## Sharing a preview

`tools/artifact-preview/build.py` packs the six pages into one page with hash links (`#speakers`, `#reflections-love`) for sharing as a private Claude preview, which can only serve a single page. It's not needed for the real site.

## Planned: chapters at other schools

Content is already namespaced by chapter in `content/<chapter>/`, and `content.js` reads the chapter from `data-chapter` on the `<html>` element (currently `princeton`). A new chapter needs its own `content/<school>/` folder and either a copy of the pages with `data-chapter="<school>"` or a small change to read the chapter from the URL. Each chapter can run its own copy of the backend.
