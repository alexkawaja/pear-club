# Setting up registrations and reflection submissions

This connects the website's three forms to email:

- **Register to attend:** a visitor enters their name and email. You get an email (reply to it with the Zoom link), and the registration is saved in a spreadsheet.
- **Submit a reflection:** a member uploads their piece as a PDF. The PDF is saved privately in a **PEAR Club reflections** folder in your Google Drive, and you get an email with the PDF attached and a **Review and approve** button. Once you approve it, the PDF becomes viewable and appears on the website by itself, usually within two minutes. Nothing is public until you approve it.
- **Share an encounter:** a visitor uploads a video. It's saved privately in a **PEAR Club encounters** folder in your Drive, logged in the **Encounters** tab, and you get an email with links to watch and review it. Approving publishes it on the Anomalous Encounters page.

It runs free on Google Apps Script, inside a Google Sheet you own. It takes about 10 minutes, once.

## Before you start

Use a Google account the club will keep after you graduate, for example a shared club Gmail. Whoever owns the spreadsheet owns the backend.

## Steps

1. **Create the spreadsheet.** Go to [sheets.new](https://sheets.new) and name it `PEAR Club website`.

2. **Open Apps Script.** In the spreadsheet, choose **Extensions → Apps Script**.

3. **Add the code.**
   - Delete everything in `Code.gs`, then paste in the contents of [`Code.gs`](Code.gs) from this folder.
   - Click **+** next to *Files*, choose **HTML**, name it `Review` (no extension), delete its contents, and paste in [`Review.html`](Review.html).

   - Click **+** next to *Services*, choose **Google Drive API**, and click **Add**. Video uploads need it.

4. **Set who gets the emails.** Near the top of `Code.gs`, edit `NOTIFY_EMAILS`. Add other officers if you like:
   ```js
   const NOTIFY_EMAILS = ['cvaksman@princeton.edu', 'jh5964@princeton.edu'];
   ```
   `SITE_URL` is already set to `https://www.pearsociety.org`. Click the save icon.

5. **Run setup once.** In the toolbar's function menu, pick `setup` and click **Run**. Google will ask for permission:
   - Click **Review permissions** and choose your account.
   - You'll see *"Google hasn't verified this app."* That's expected, because it's your own script. Click **Advanced → Go to PEAR Club website (unsafe)**, then **Allow**. It asks to send email, edit the spreadsheet, manage Drive files (to store and share submissions), and connect to an external service (Google Drive, to receive videos).

   The spreadsheet now has **Registrations**, **Reflections**, and **Encounters** tabs, and your Drive has folders for reflections and encounters.

6. **Publish it as a web app.** Click **Deploy → New deployment**. Click the gear next to *Select type* and choose **Web app**. Set:
   - **Execute as:** Me
   - **Who has access:** Anyone

   Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).

7. **Connect the website.** Paste the URL into `content/princeton/settings.md`:
   ```
   backend: https://script.google.com/macros/s/AKfy.../exec
   ```
   Commit the change.

8. **Test it.** On the website, register for a talk with your own email. You should get an email within a minute and see a new row in the Registrations tab. Then submit a test reflection with any PDF, approve it from the email, check that it appears on the Reflections page, and reject it again to take it down.

## Day to day

- **Registrations:** reply to each email with the Zoom link, or open the Registrations tab and email everyone for a talk at once.
- **Reflections:** read the attached PDF, click **Review and approve**, then click **Approve and publish** or **Reject**. The review page needs that extra click on purpose: some email systems open links automatically to scan them, and this way a scan can't approve anything.
- **Fixing a title or name before publishing:** edit the Title, Author, or Description cell in the Reflections tab, then approve. To fix the piece itself, ask the author to resubmit.
- **Taking a piece down:** open its review link again and click **Reject**, or change its Status cell to `Rejected`.
- **Approving from the spreadsheet:** you can also just change a Status cell to `Approved`. The site picks it up within two minutes.

## Changing the code later

After editing `Code.gs`, run `setup` again (it asks for any new permissions), then go to **Deploy → Manage deployments**, click the pencil, set **Version** to **New version**, and click **Deploy**. This keeps the same web address, so the website doesn't need updating.

## Handing it over

Before you graduate, share the spreadsheet with the next president and transfer ownership (**Share → their name → Transfer ownership**). They should then redeploy (Deploy → New deployment) from their account and put the new URL in `settings.md`.

## Limits

Google lets a free account send about 100 emails a day from a script, far more than the club needs. PDFs can be up to 10 MB and videos up to 200 MB. Videos count toward your Drive storage (15 GB on a free account), so delete rejected ones from the **PEAR Club encounters** folder. The site accepts at most 15 videos every six hours and stops when less than 1 GB is free. Use a regular Google account rather than a Princeton one: university accounts may block "anyone with the link" sharing, which the website needs to show approved PDFs. Submissions are limited to one per email address per minute, and the forms include a hidden field that filters out most spam bots. Because every reflection waits for your approval, spam never reaches the site.
