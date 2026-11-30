// Development check: prints a Google Doc's text as the app sees it (placeholders left = not filled).
//   node --env-file=.env.local --experimental-transform-types scripts/show-doc-text.mts <docId>
import { createClient } from "@supabase/supabase-js";
import { GoogleClient } from "../supabase/functions/_shared/google.ts";
import { extractText } from "../src/lib/reports/placeholders.ts";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);
const { data: refreshToken } = await db.rpc("get_drive_refresh_token");
const google = new GoogleClient({ clientId: process.env.GOOGLE_OAUTH_CLIENT_ID!, clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!, refreshToken });
const doc = await google.getDocument(process.argv[2]);
const file = await google.getFile(process.argv[2], "name,parents,appProperties");
console.log(JSON.stringify({ name: file.name, parents: file.parents, appProperties: file.appProperties }));
console.log(extractText(doc).trim());
