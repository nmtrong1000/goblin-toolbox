# Phase 15: Rate limit that says how long to wait

**Goal:** when a client is over the rate limit, every tool API says in a standard way how many seconds to wait. AI agents wait that long and continue without help. There is still one limit for all tools.

**Complexity:** medium. Touches `packages/server-kit`, the contracts, the agent guides, the skill and one Vercel WAF rule. New dependency: `@vercel/firewall`. No UI change.

## Requirements

- **Answer:** `429` with the header `Retry-After: 60` and the body `{ "code": "RATE_LIMITED", "message", "retryAfterSeconds": 60 }`, the same from every tool. 60 seconds is the length of the window.
- **Limit:** 100 requests per IP address per 60 seconds for all tools together, as before. A new tool needs no code or setting.
- **Not counted:** health and cron routes.
- **Check fails or takes more than 1 second:** the request goes through and one line without the IP address is logged.
- **Agents:** the skill and every guide say: wait `Retry-After` seconds, send the same request again, at most 3 times; send many requests one after another; without the header, wait 60 seconds; if it still fails, tell the user what is done and what is left.
- **Mock Data guide:** Mock Data gets its agent guide, which Phase 11 left out. Agents need it to find the tool.
- **Out of scope:** a lower limit for one tool, API keys, the exact time that is left, headers with the remaining quota, a queue.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| L0 | Test a rule with a rate limit ID on Hobby | — | [x] |
| L1 | Rate limit in `createApp()` | L0 | [x] |
| L2 | `RATE_LIMITED` in both contracts, the Markdown to PDF guide, the skill and the `new-tool` template | L1 | [x] |
| L3 | Mock Data agent guide and its test | L2 | [x] |
| L4 | ADR 0005, conventions, runbook, HLD | L1 | [x] |
| L5 | Repo owner sets `RATE_LIMIT_SECRET` in Production before the deployment, changes the WAF rule after it, and runs the check in the runbook | L1 | [x] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- Before the merge, on a temporary Vercel project: 60 requests to Mock Data, then 41 to Markdown to PDF. Request 101 gets the `429`. After 60 seconds without requests, the next one is accepted.
- After the merge and the rule change, on production: the same test, and Haiku with the skill and 110 small Mock Data files, 3 runs. Use up the limit just before each run: 110 requests sent one after another can take longer than 60 seconds and then never reach it.

## Decisions

- Limit check (PLANNING): `@vercel/firewall` with one rule, no new vendor. See [ADR 0005](../design/decisions/0005_RATE_LIMIT_IN_FUNCTION.md).
- Counting key (DESIGN): `header:x-vercel-rate-limit-key`. The spike showed that `ip` counts the function and not the client.
- Order of middleware (DESIGN): the request log and the limit now run before the JSON parser. A malformed or too large body still counts toward the limit, and it now gets a request log line.
- Rollout (PLANNING): deploy first, then change the WAF rule. Until then the old rule on `/api/` still limits, so there is always a limit.

## Verification

Before the merge, on a temporary Vercel Hobby project with this code (2026-12-27, project deleted after the test):

- **One limit for two tools:** 60 Mock Data and 40 Markdown to PDF preview requests were accepted. Requests 101 (Markdown to PDF) and 102 (Mock Data) got `429`, `Retry-After: 60` and the `RATE_LIMITED` body. Both health routes answered `200`. After 61 seconds the next request was accepted.
- **Load:** 300 heavy Mock Data requests at the same time: 100 accepted, 200 refused. A false `x-real-ip` and a port in `Host` did not help to pass.
- **Agent:** Haiku with the skill saved 110 of 110 files and used no replacement. The run took 102 seconds, so it did not reach the limit. Its script was then run with the limit used up: it got `429`, waited 60 seconds and saved all files.
- **Vercel's own protection:** after several bursts from one IP address, Vercel answered `403` with a "Security Checkpoint" page for some minutes. This is not our limit and has no JSON body.

On production (2026-12-28), after [PR #7](https://github.com/nmtrong1000/goblin-toolbox/pull/7) was merged as `fef9875`:

- **Rollout:** `RATE_LIMIT_SECRET` was set after the first deployment of the merge, so the same commit was deployed again to give it to the functions. Then the WAF rule was changed and published as in the runbook.
- **Runbook check:** 105 Mock Data requests in 7 seconds: 100 accepted (`400`, no body), 5 refused. The next request got `429`, `Retry-After: 60` and the `RATE_LIMITED` body. The Mock Data health route still answered `200`.
- **Tools:** after the rule change, both APIs answered normal requests (Mock Data JSON, a Markdown to PDF file).
- **Not run on production:** the test with both tools under one limit and the 3 Haiku runs. The repo owner accepted the results above. Before the merge, the temporary project covered the first test and one Haiku run.
