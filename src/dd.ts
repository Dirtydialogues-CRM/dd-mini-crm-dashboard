/**
 * Minimal client for the Dirty Dialogues REST API.
 *
 * Reference: https://api.dirtydialogues.com/skill.md
 * Base URL:  https://api.dirtydialogues.com/api/v1.0
 * Auth:      header `x-api-key: dd_live_<prefix>_<secret>`
 *
 * This client is deliberately GET-only: the dashboard makes no write calls.
 *
 * An organisation key is bound to one organisation, so no organisation id or
 * `organisation-identification` header is ever sent.
 */

export const DD_API_BASE = "https://api.dirtydialogues.com/api/v1.0";

export class DdApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
    message: string,
  ) {
    super(message);
    this.name = "DdApiError";
  }
}

/** Read DD_API_KEY from the environment, or exit with a clear message. */
export function requireApiKey(): string {
  const key = process.env.DD_API_KEY?.trim();
  if (!key) {
    console.error(
      [
        "DD_API_KEY is not set.",
        "",
        "Create a key in Dirty Dialogues under Settings -> API keys (Owner only),",
        "then either export it:",
        "  export DD_API_KEY=dd_live_xxxxxxxx_xxxxxxxx",
        "or copy .env.example to .env and run: npm run start:env",
        "",
        "API reference: https://api.dirtydialogues.com/skill.md",
      ].join("\n"),
    );
    process.exit(1);
  }
  if (!/^dd_(live|test)_/.test(key)) {
    console.error(
      "DD_API_KEY does not look like a Dirty Dialogues organisation key (expected dd_live_... or dd_test_...).",
    );
    process.exit(1);
  }
  return key;
}

type Query = Record<string, string | number | undefined>;

export interface RequestOptions {
  query?: Query;
  headers?: Record<string, string>;
}

export class DdClient {
  constructor(private readonly apiKey: string) {}

  async request<T = unknown>(
    method: "GET",
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const url = new URL(DD_API_BASE + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
    const headers: Record<string, string> = {
      "x-api-key": this.apiKey,
      Accept: "application/json",
      ...(opts.headers ?? {}),
    };

    const res = await fetch(url, { method, headers });

    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      // Some errors are plain text, e.g. "401 Unauthorized."
    }

    if (!res.ok) {
      throw new DdApiError(res.status, parsed, explain(res.status, parsed, res.headers));
    }
    return parsed as T;
  }

  get<T = unknown>(path: string, opts?: RequestOptions) {
    return this.request<T>("GET", path, opts);
  }
}

function bodyMessage(body: unknown): string {
  if (typeof body === "string") return body;
  if (body && typeof body === "object" && "message" in body) {
    return String((body as { message: unknown }).message);
  }
  return JSON.stringify(body);
}

/** Turn the documented error cases from skill.md into readable messages. */
function explain(status: number, body: unknown, headers: Headers): string {
  const msg = bodyMessage(body);
  switch (status) {
    case 401:
      return `401: ${msg} The key is invalid, revoked or expired, or its access level is too low for this call (if whoami works, it is the level).`;
    case 403:
      return `403: ${msg}`;
    case 404:
      return `404: not reachable with this key (unknown id, another organisation, or outside the key's model/platform scope).`;
    case 409:
      return `409: ${msg}`;
    case 422:
      return `422: ${msg}`;
    case 429: {
      const retry = headers.get("retry-after");
      return `429: rate limited.${retry ? ` Retry after ${retry} s.` : ""}`;
    }
    default:
      return `${status}: ${msg}`;
  }
}

/** Shape of GET /whoami, as documented in skill.md. */
export interface WhoAmI {
  organisation: { id: string; name: string };
  access_level: string;
  scopes: string[];
  rate_limit_per_minute: number;
}
