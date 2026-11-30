// Development helper: creates a sample report template (a Google Doc with {{placeholders}}, one of
// them inside a table) and a "Reports (WIL test)" output folder inside the connected root, using
// the app's own Drive connection. Only creates files; never changes existing ones.
// Replace with the office-approved templates once they are provided.
//   node --env-file=.env.local --experimental-transform-types scripts/create-sample-template.mts
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);
const { data: refreshToken } = await db.rpc("get_drive_refresh_token");
const { data: config } = await db.from("drive_config").select("root_id").eq("id", 1).single();
if (!refreshToken || !config?.root_id) throw new Error("Connect Google Drive and choose a folder first.");

const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  body: new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!, client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
    refresh_token: refreshToken, grant_type: "refresh_token",
  }),
});
const { access_token } = await tokenRes.json();
const auth = { Authorization: `Bearer ${access_token}` };

const folderRes = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name", {
  method: "POST",
  headers: { ...auth, "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Reports (WIL test)", mimeType: "application/vnd.google-apps.folder", parents: [config.root_id] }),
});
const folder = await folderRes.json();

const html = `<html><body>
<h1>Event Accomplishment Report</h1>
<p>Report code: {{report_code}}</p>
<p>Event: {{event_title}}</p>
<p>Date: {{event_date}} &middot; Venue: {{venue}}</p>
<table border="1"><tr><td>Number of participants</td><td>{{participants}}</td></tr>
<tr><td>Related document</td><td>{{related_code}}</td></tr></table>
<p>Summary: {{summary}}</p>
<p>Prepared by {{prepared_by}} on {{today}}</p>
</body></html>`;
const boundary = "wil-sample-boundary";
const body =
  `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
  JSON.stringify({ name: "WIL Sample Event Accomplishment Template", mimeType: "application/vnd.google-apps.document", parents: [config.root_id] }) +
  `\r\n--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${html}\r\n--${boundary}--`;
const docRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink", {
  method: "POST",
  headers: { ...auth, "Content-Type": `multipart/related; boundary=${boundary}` },
  body,
});
const doc = await docRes.json();
if (!folder.id || !doc.id) throw new Error(`Create failed: ${JSON.stringify({ folder, doc })}`);
console.log(JSON.stringify({ outputFolderId: folder.id, templateDocId: doc.id, templateUrl: doc.webViewLink }));
