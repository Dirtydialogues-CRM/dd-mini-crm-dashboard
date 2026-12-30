# dd-mini-crm-dashboard

A small, **read-only** dashboard for a [Dirty Dialogues](https://dirtydialogues.com) agency: unread chats, unread per model, live sales, recent sales, revenue and fan counts on one local page. Plain Node + one HTML file, no framework and no runtime dependencies.

> Independent software; not affiliated with OnlyFans or any other platform.
> **18+ only.**

## What it does

A local server on `http://127.0.0.1:3000` calls these Dirty Dialogues read routes and shows them as panels. **It makes no write calls**: the API client in `src/dd.ts` can only send `GET`, and the local server answers only `GET`.

| Panel | Route (MCP tool) | Scope |
| --- | --- | --- |
| Organisation and key | `GET /whoami` (`whoami`) | none |
| Unread chats | `GET /chats/all/v2?models=ALL&platforms=ALL&filters=unread` (`list_all_chats_v2`) | `chats:read` |
| Unread per model | `GET /organisations/dashboard/model-unread/v2` (`get_model_unread_counts`) | `analytics:read` |
| Live sales, last 24 h | `GET /sales/live` (`list_live_sales`) | `sales:read` |
| Recent sales | `GET /organisations/dashboard/recent-sales` (`list_dashboard_recent_sales`) | `analytics:read` |
| Revenue, 7 days and this year | `GET /organisations/dashboard/new-revenue` (`get_dashboard_revenue`) | `analytics:read` |
| Fans per model and platform | `GET /organisations/dashboard/audience` (`get_dashboard_audience`) | `analytics:read` |
| Models | `GET /organisations/models` (`list_models`) | `org:read` |

If the key lacks a scope, that one panel shows the error and the rest still load.

The API key stays on the local server and is never sent to the browser. Results are cached for 60 seconds (Refresh skips the cache, at most every 15 seconds), so the eight calls per refresh stay far below the default 60 requests per minute per key.

## Setup

Requirements: Node 20.6 or later and a Dirty Dialogues agency account. New agencies get a **14-day trial, starts when you add a card**.

1. In Dirty Dialogues, open **Settings → API keys** (Owner only) and create a key with **read scopes only**: `chats:read`, `sales:read`, `analytics:read`, `org:read`. Give it **Chat manager** level: with a Chatter-level key the sales and revenue panels come back empty or zero. Give it an expiry date.
2. Install, build and run:

   ```bash
   npm install
   npm run build
   export DD_API_KEY=dd_live_xxxxxxxx_xxxxxxxx
   npm start
   ```

   Or copy `.env.example` to `.env` and run `npm run start:env`.
3. Open <http://127.0.0.1:3000>.

If `DD_API_KEY` is missing, the server does not start and says how to set it. `PORT` and `HOST` are optional. It listens on `127.0.0.1` only by default; don't expose it to the internet without your own login in front of it, because anyone who can open the page sees your agency's data.

## Notes on the numbers

- **Live sales** are validated, priced sales from the last 24 hours, without mass-DM sales, at most 30 rows. Prices are converted to USD.
- **Recent sales** are the 50 most recently updated sales and include pending ones (see the Validated column) and refunds.
- **Revenue** is validated gross revenue in USD, without mass-message sales; refunds count negative. It is cached upstream for 59 minutes.
- **Fans** are the platform's fan and follower counts per model and platform; a `?` delta means unknown, not "no change".

## Limits of this example

- skill.md documents the chat-list response (`{total, unread, chats, pinned, allow_auto_read}`) but not every field of a chat entry, and the inner shape of `fan`, `model` and `sold_by` in sales rows. The page shows a name where it finds one and the raw value otherwise.
- There is no per-fan list across the whole agency in this example: the fan-list member routes need a list id, so they are left out.
- No webhooks or event stream exist for API keys today; this page polls.

## Links

- API reference (source of truth): <https://api.dirtydialogues.com/skill.md>
- Developer docs and MCP setup: <https://dirtydialogues-crm.github.io/>
- Help center: <https://help.dirtydialogues.com/>
- Draft-and-approve reply example: [dd-ai-reply-with-approval](https://github.com/Dirtydialogues-CRM/dd-ai-reply-with-approval)

## License

MIT, see [LICENSE](./LICENSE).
