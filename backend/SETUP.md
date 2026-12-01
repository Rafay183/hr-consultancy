# Inquiry system setup (about 10 minutes, free)

The website form sends each inquiry to a small Google Apps Script program, which works like a mini-server inside your Google account. The program:

- saves the inquiry in a Google Sheet
- emails you about every new lead
- sends the client an automatic acknowledgment email

## Steps

1. Go to https://sheets.new while signed in to the Google account that should receive leads. Name the sheet **Website Leads**.
2. In the sheet, open **Extensions → Apps Script**.
3. Delete the sample code. Paste the whole contents of `Code.gs` from this folder and click **Save**.
4. Optional: in `CONFIG` at the top, set `OWNER_EMAIL` to the address that should receive lead alerts. If you leave it empty, alerts go to the sheet owner.
5. In the function menu at the top, select **setup** and click **Run**. Google will ask for permission: choose your account → **Advanced** → **Go to project** → **Allow**. This creates the *All Leads* sheet, a Dashboard and one view per service.
6. Click **Deploy → New deployment**. Click the gear icon → **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**

   Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
7. Paste that URL into `form_endpoint` in `src/content.py`, rebuild and push. Or send it to Claude to do this for you.
8. Optional: to keep "Last Updated" accurate when you change a status, go to **Triggers (clock icon) → Add trigger**. Choose `onEdit` → *From spreadsheet* → *On edit*.

## Managing leads

- Change the **Status** column: New → Contacted → Quoted → Won / Lost (or Spam).
- Write follow-ups in **Owner Notes**.
- The **Dashboard** counts leads by service and status. The service tabs show each service's leads automatically.

## Limits

- Free Gmail accounts can send about 100 emails a day through Apps Script. Google Workspace accounts get a higher limit.
- Each inquiry uses 2 emails: one alert to you and one acknowledgment to the client.
