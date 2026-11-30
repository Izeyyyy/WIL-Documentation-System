// Development check: reads each registered file back from Google Drive and compares the private
// appProperties code and the file name with the database (NFR-RE-04: only appProperties change).
//   node --env-file=.env.local --experimental-transform-types scripts/check-app-properties.mts
import { createClient } from "@supabase/supabase-js";
import { CODE_PROPERTY, GoogleClient } from "../supabase/functions/_shared/google.ts";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);
const { data: refreshToken } = await db.rpc("get_drive_refresh_token");
const google = new GoogleClient({
  clientId: process.env.GOOGLE_OAUTH_CLIENT_ID!,
  clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
  refreshToken,
});
const { data: docs, error } = await db.from("documents").select("document_code, drive_file_id, drive_files(name, app_properties_synced)");
if (error) throw error;

let mismatches = 0;
for (const d of docs as unknown as { document_code: string; drive_file_id: string; drive_files: { name: string; app_properties_synced: boolean } }[]) {
  const file = await google.getFile(d.drive_file_id, "name,appProperties");
  const onDrive = file.appProperties?.[CODE_PROPERTY];
  const ok = !d.drive_files.app_properties_synced || onDrive === d.document_code;
  if (!ok || file.name !== d.drive_files.name) mismatches++;
  console.log(`${d.document_code.padEnd(22)} drive=${onDrive ?? "(pending)"} synced=${d.drive_files.app_properties_synced} name-unchanged=${file.name === d.drive_files.name}`);
}
console.log(mismatches ? `FAIL: ${mismatches} mismatch(es)` : "PASS");
process.exit(mismatches ? 1 : 0);
