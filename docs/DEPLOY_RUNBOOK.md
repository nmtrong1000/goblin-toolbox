# Deploy runbook

How to run, deploy, configure and operate Goblin Toolbox as it is today. It describes the current setup only; what each phase verified in production is recorded in that phase's file in `docs/phases/`.

## Setup

- One Vercel project, `goblin-toolbox`, linked to the GitHub repo. Production domain: `https://goblin-toolbox.vercel.app`.
- [Vercel Services](https://vercel.com/docs/services) (beta): `vercel.json` defines one service for the Host, one static service per tool UI remote and one function per tool API service, plus the public route table. Every service builds separately but ships in the same deployment, so a deployment or rollback always moves all services together.
- Region `sin1` for every function.
- Vercel CLI is a pinned dev dependency (`vercel` 66.6.0). Use `pnpm exec vercel …`; link the repo once with `vercel link`.

| Service | Root | Serves |
|---|---|---|
| `host` | `host/` | `/`, `/vaults/*`, `/tools/*`, `/catalog.json`, `/llms.txt`, `/agents/<slug>.md`, `/contracts/<slug>.html`, `/contracts/<slug>.yaml` |
| `<slug>-ui` | `tools/<slug>/ui/` | `/remotes/<slug>/*` |
| `<slug>-api` | `tools/<slug>/api/` | `/api/tools/<slug>/*`, `/api/cron/<slug>-*` |

## Agent access

- The Host build writes `/llms.txt`, `/agents/<slug>.md` and `/contracts/<slug>.yaml` from the files in `tools/<slug>/docs/`. A broken agent guide fails the build.
- Raise `version` in `.claude-plugin/marketplace.json` when `skills/` changes. Without it, Claude Code users do not get the change.
- `redirects` in `vercel.json` send a request for `/`, `/vaults/*` or `/tools/*` with `text/markdown` in `Accept` to `/llms.txt` (`307`). Browsers and `Accept: */*` get the page. `pnpm start` ignores these redirects, so check them after a deployment:

  ```sh
  curl -sI -H 'Accept: text/markdown' https://goblin-toolbox.vercel.app/ | grep -i location
  ```

## Local development

```sh
pnpm install
pnpm start
```

`pnpm start` runs `vercel dev --local`: every service in `vercel.json` behind <http://localhost:5173>, with reload on change. No Vercel login or environment variables are needed. The Host's dev command generates `catalog.json`, the agent files and the contract pages before starting Vite; it stops when a tool in a vault has a broken agent guide.

- A tool's own local setup (local binaries, dev-only variables) is in its `tools/<slug>/README.md`, section "Operations".
- `pnpm test` runs unit tests; `pnpm test:ui` runs Playwright against the local stack and starts it if it is not running, then stops it with SIGTERM.
- Stop the local stack with Ctrl+C or SIGTERM, never `kill -9`: `vercel dev` runs each service in its own process group and stops them only when it can handle the signal. After a forced kill, the Vite and tsx processes keep running and can serve old code; find them with `ps aux | grep goblin-toolbox`.

## Deploy

| Target | How |
|---|---|
| Preview | Push a branch and open a pull request; Vercel builds a preview deployment. Manual: `vercel deploy --target preview` |
| Production | Merge into `main`; Vercel deploys production from `main`. Manual: `vercel deploy --prod` |

- GitHub Actions (`.github/workflows/ci.yml`) runs lint, format, typecheck, build, unit, API and browser tests on every push to `main`, and on a pull request that has the label `ready` (`gh pr edit <number> --add-label ready`). A change to documents that no test or build reads skips the tests. Vercel deploys independently of CI, so check that `ci-passed` is green before merging; a pull request without the label is not checked.
- Preview deployments are protected. Use `vercel curl <path> --deployment <url>` for authenticated checks, or open them in a browser signed in to Vercel.
- After a production deployment, check the health of every API service and open the Host.

## Environment variables

Set them in **Vercel → Project → Settings → Environment Variables**, then redeploy so functions receive the new values. Never commit `.env.local` or values copied from Vercel. Pull values for local use with `vercel env pull .env.local`.

Each tool lists its own variables, with the environments they are set in, in its `tools/<slug>/README.md`, section "Operations". Integrations may add variables the code does not read.

One variable is shared by all tools: `RATE_LIMIT_SECRET`, a long random text (`openssl rand -hex 32`), set in Production. `@vercel/firewall` adds it to the client key of the rate limit. Without it the limit works, but a person who knows the IP address of a client can use up the limit of that client ([ADR 0005](./design/decisions/0005_RATE_LIMIT_IN_FUNCTION.md)).

## Functions

- Function settings live on the tool's API service in `vercel.json` (`functions`), e.g. `maxDuration` and `includeFiles`; each tool lists its values in its README.
- On the Hobby plan memory is fixed at 2048 MB and 1 vCPU and cannot be set per service.
- Each API service has a health route, described in [API_CONVENTIONS.md](./conventions/API_CONVENTIONS.md).

## Cron jobs

Cron jobs are declared in `vercel.json` (`crons`) by the tool that needs them and run on production only.

Each tool lists its cron jobs (path, schedule, purpose) in its README.

- List: `vercel crons ls`.
- Run now: `vercel crons run /api/cron/<slug>-<job>`, or **Run** in **Vercel → Project → Settings → Cron Jobs**.
- Vercel sends `Authorization: Bearer $CRON_SECRET`; without it the route returns `401`.

## Caching and firewall

- Hashed files under `/assets/*` (Host) and `/remotes/<slug>/assets/*` (remotes) are cached for one year as immutable. HTML and `remoteEntry.js` revalidate, so a new deployment is picked up at once.
- WAF rule `API rate limit`: 100 requests per client IP address per 60 seconds, for all tools together. The functions ask this rule through `@vercel/firewall` and send the `429` themselves ([ADR 0005](./design/decisions/0005_RATE_LIMIT_IN_FUNCTION.md)). Review the number against real traffic before you lower it. When the window changes, change `retryAfterSeconds` in `packages/server-kit/src/middleware/rateLimit.ts` too.

  | Setting | Value |
  |---|---|
  | Condition | `@vercel/firewall` rate limit ID (`rate_limit_api_id`) equals `tool-api` |
  | Limit | 100 requests, 60 seconds, fixed window |
  | Counting key | `header:x-vercel-rate-limit-key`. With `ip`, the rule counts the function and not the client |
  | Action | `rate_limit` (429) |

  Hobby allows one rate limit rule per project, so change the rule that exists:

  ```sh
  vercel firewall rules update "API rate limit" --condition '{"type":"rate_limit_api_id","op":"eq","value":"tool-api"}' --action rate_limit --rate-limit-requests 100 --rate-limit-window 60 --rate-limit-keys header:x-vercel-rate-limit-key --rate-limit-action rate_limit --yes
  vercel firewall diff
  vercel firewall publish
  ```

  Check it after a change of the rule or of `@vercel/firewall`. The last lines must be `429`:

  ```sh
  for i in $(seq 1 105); do curl -s -o /dev/null -w '%{http_code}\n' -X POST https://goblin-toolbox.vercel.app/api/tools/mock-data; done | uniq -c
  ```

  The requests have no body, so the accepted ones answer `400`. Run it again when the requests took more than 60 seconds or the window changed during the run.
- When the limit was not checked, the log has `Rate limit not checked` with a `reason` (`TimeoutError`: no answer in 1 second; `TypeError`: the call failed; `Error`: an unexpected answer), or `Rate-limit ID 'tool-api' not configured` when the rule is missing. The requests went through.

## Logs

- **Vercel → Project → Logs**, or `vercel logs --deployment <url>`. Filter by service, e.g. `<slug>-api`.
- Every API log line is JSON with the request ID, method, path, status and duration; the `x-request-id` response header gives the ID of a request. Request and response bodies are never logged.

## Rollback

All services roll back together.

1. **Vercel → Project → Deployments**, open the last known-good production deployment and select **Promote to Production** (or **Instant Rollback**). CLI: `vercel promote <deployment-url> --yes`.
2. Check that `https://goblin-toolbox.vercel.app` serves that deployment (`vercel inspect goblin-toolbox.vercel.app`) and that every health endpoint returns `200`.
3. When the fix is ready, merge it into `main`, or promote the newer deployment again the same way.

Deployments before Phase 15 do not check the rate limit themselves. Before a rollback to one of them, change the WAF rule back, so that there is always a limit:

```sh
vercel firewall rules update "API rate limit" --condition '{"type":"path","op":"pre","value":"/api/"}' --action rate_limit --rate-limit-requests 100 --rate-limit-window 60 --rate-limit-keys ip --rate-limit-action rate_limit --yes
vercel firewall diff
vercel firewall publish
```

After the newer deployment is live again, set the rule as in "Caching and firewall".
