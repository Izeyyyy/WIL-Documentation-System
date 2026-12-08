// Minimal Google Drive/Docs REST client shared by the Next server (Node) and the sync-drive
// Edge Function (Deno). Uses fetch only. Never moves, renames or deletes existing files:
// the only writes are appProperties, report copies, and deleting a report copy that failed.

export const FOLDER_MIME = "application/vnd.google-apps.folder";
export const DOC_MIME = "application/vnd.google-apps.document";
export const CODE_PROPERTY = "wilDocumentCode";

/** The refresh token was revoked or expired (Testing-mode apps: after 7 days). Reconnect needed. */
export class GoogleAuthError extends Error {
  constructor(message = "Google access expired or was revoked. An Administrator must reconnect Google Drive.") {
    super(message);
    this.name = "GoogleAuthError";
  }
}

/** Non-retryable Google API error (403 permission, 404 not found, 400...). */
export class GoogleApiError extends Error {
  constructor(public status: number, message: string, public reason?: string) {
    super(message);
    this.name = "GoogleApiError";
  }
}

/** Still rate-limited after all retries. */
export class GoogleRateLimitError extends Error {
  constructor() {
    super("Google rate limit: still refused after 5 retries. The run will be retried later.");
    this.name = "GoogleRateLimitError";
  }
}

export type GoogleCredentials = { clientId: string; clientSecret: string; refreshToken: string };

type FetchLike = typeof fetch;
type Sleep = (ms: number) => Promise<void>;

const RATE_LIMIT_REASONS = new Set(["rateLimitExceeded", "userRateLimitExceeded", "backendError"]);
export const MAX_RETRIES = 5;

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
  createdTime?: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  trashed?: boolean;
  driveId?: string;
  appProperties?: Record<string, string>;
};

export const FILE_FIELDS = "id,name,mimeType,parents,createdTime,modifiedTime,size,webViewLink,trashed,driveId,appProperties";

export class GoogleClient {
  private accessToken: string | null = null;
  private expiresAt = 0;

  constructor(
    private creds: GoogleCredentials,
    private fetchImpl: FetchLike = fetch,
    private sleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  ) {}

  private async token(): Promise<string> {
    if (this.accessToken && Date.now() < this.expiresAt - 60_000) return this.accessToken;
    const res = await this.fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.creds.clientId,
        client_secret: this.creds.clientSecret,
        refresh_token: this.creds.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (body.error === "invalid_grant") throw new GoogleAuthError();
      throw new GoogleApiError(res.status, `Google token refresh failed: ${body.error_description || body.error || res.status}`);
    }
    this.accessToken = body.access_token;
    this.expiresAt = Date.now() + (body.expires_in ?? 3600) * 1000;
    return this.accessToken!;
  }

  /** JSON request with exponential backoff on rate limits and 5xx, up to MAX_RETRIES retries. */
  async request<T>(url: string, init: { method?: string; body?: unknown; query?: Record<string, string | number | boolean | undefined> } = {}): Promise<T> {
    const target = new URL(url);
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) target.searchParams.set(k, String(v));

    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(target, {
        method: init.method ?? "GET",
        headers: {
          Authorization: `Bearer ${await this.token()}`,
          ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
      if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;

      const body = await res.json().catch(() => ({}));
      const reason: string | undefined = body?.error?.errors?.[0]?.reason ?? body?.error?.status;
      const retryable = res.status === 429 || res.status >= 500 || (res.status === 403 && RATE_LIMIT_REASONS.has(reason ?? ""));
      if (res.status === 401) {
        this.accessToken = null; // force a refresh once; a second 401 surfaces as an error
        if (attempt === 0) continue;
      }
      if (!retryable) throw new GoogleApiError(res.status, body?.error?.message ?? `Google API error ${res.status}`, reason);
      if (attempt >= MAX_RETRIES) throw new GoogleRateLimitError();
      await this.sleep(2 ** attempt * 500 + Math.floor(Math.random() * 250));
    }
  }

  // ------------------------------------------------------------ Drive

  getDrive(id: string) {
    return this.request<{ id: string; name: string }>(`https://www.googleapis.com/drive/v3/drives/${encodeURIComponent(id)}`);
  }

  getFile(id: string, fields = FILE_FIELDS) {
    return this.request<DriveFile>(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
      query: { fields, supportsAllDrives: true },
    });
  }

  /** All pages of files.list. `driveId` switches to Shared Drive corpora. */
  async listAll(q: string, driveId?: string): Promise<DriveFile[]> {
    const files: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.request<{ files: DriveFile[]; nextPageToken?: string }>("https://www.googleapis.com/drive/v3/files", {
        query: {
          q,
          fields: `nextPageToken,files(${FILE_FIELDS})`,
          pageSize: 1000,
          pageToken,
          supportsAllDrives: true,
          includeItemsFromAllDrives: true,
          ...(driveId ? { corpora: "drive", driveId } : { corpora: "user" }),
        },
      });
      files.push(...page.files);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return files;
  }

  async getStartPageToken(driveId?: string): Promise<string> {
    const res = await this.request<{ startPageToken: string }>("https://www.googleapis.com/drive/v3/changes/startPageToken", {
      query: { supportsAllDrives: true, driveId },
    });
    return res.startPageToken;
  }

  /** All changes since `pageToken`. Returns the new start token. */
  async listChanges(pageToken: string, driveId?: string) {
    const changes: { fileId: string; removed?: boolean; file?: DriveFile }[] = [];
    let next: string | undefined = pageToken;
    let newStartPageToken = pageToken;
    while (next) {
      const page: { changes: typeof changes; nextPageToken?: string; newStartPageToken?: string } = await this.request(
        "https://www.googleapis.com/drive/v3/changes",
        {
          query: {
            pageToken: next,
            pageSize: 1000,
            fields: `nextPageToken,newStartPageToken,changes(fileId,removed,file(${FILE_FIELDS}))`,
            supportsAllDrives: true,
            includeItemsFromAllDrives: true,
            includeRemoved: true,
            driveId,
          },
        }
      );
      changes.push(...page.changes);
      next = page.nextPageToken;
      if (page.newStartPageToken) newStartPageToken = page.newStartPageToken;
    }
    return { changes, newStartPageToken };
  }

  /** The only write to an existing file: a private app property carrying the document code. */
  setDocumentCode(fileId: string, code: string) {
    return this.request<{ id: string }>(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
      method: "PATCH",
      query: { supportsAllDrives: true, fields: "id" },
      body: { appProperties: { [CODE_PROPERTY]: code } },
    });
  }

  copyFile(fileId: string, name: string, parentId: string) {
    return this.request<DriveFile>(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/copy`, {
      method: "POST",
      query: { supportsAllDrives: true, fields: FILE_FIELDS },
      body: { name, parents: [parentId] },
    });
  }

  /** Only used to remove a report copy this app just created when generation failed. */
  deleteOwnCopy(fileId: string) {
    return this.request<void>(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
      method: "DELETE",
      query: { supportsAllDrives: true },
    });
  }

  // ------------------------------------------------------------ Docs

  getDocument(documentId: string) {
    return this.request<GoogleDocument>(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`);
  }

  replaceAllText(documentId: string, replacements: Record<string, string>) {
    return this.request(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`, {
      method: "POST",
      body: {
        requests: Object.entries(replacements).map(([find, replace]) => ({
          replaceAllText: { containsText: { text: find, matchCase: true }, replaceText: replace },
        })),
      },
    });
  }
}

export type GoogleDocument = { documentId: string; title: string; body?: { content?: unknown[] }; [k: string]: unknown };

/** Extracts a Drive/folder/doc ID from a URL or returns the trimmed input when it already is one. */
export function parseDriveId(input: string): string | null {
  const text = input.trim();
  const fromUrl = text.match(/\/(?:folders|drives|d)\/([A-Za-z0-9_-]{10,})/) ?? text.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (fromUrl) return fromUrl[1];
  return /^[A-Za-z0-9_-]{10,}$/.test(text) ? text : null;
}
