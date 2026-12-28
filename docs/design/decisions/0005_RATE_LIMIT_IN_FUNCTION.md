---
id: adr-0005
status: accepted
date: 2026-12-27
---

# ADR 0005: Check the rate limit in the function with `@vercel/firewall`

Replaces [ADR 0002](./0002_RATE_LIMIT_VERCEL_WAF.md).

## Context

With ADR 0002, the Vercel WAF refused a request over the limit before the function ran. Its `429` has no JSON body and does not say how long to wait. AI agents that send many requests retried too early or gave up. The Hobby plan allows one rate limit rule per project, so there is one limit for all tools.

A spike on a temporary Hobby project (2026-12-27) showed:

- Hobby accepts a rule whose condition is a rate limit ID, and the function can use it.
- **The counting key decides who is counted.** With the key `ip`, the default of the CLI, the rule counts the IP address of the function, not of the client: two client keys shared one count, and in runs of 101 and 300 requests from one client none was refused. With the key `header:x-vercel-rate-limit-key`, the header in which the SDK sends the client key, each client key had its own count: exactly 100 requests passed, then `429`, and 60 seconds later the next request passed. The Vercel docs do not describe this.
- In a warm function the check takes about 13–40 ms. The first check of an instance took up to about 400 ms.
- With this design on Vercel, one burst of 300 heavy Mock Data requests gave exactly 100 accepted and 200 refused. In one busy local process, checks do time out and those requests pass; Vercel spreads the load over instances. Watch for `TimeoutError` in the logs. A false `x-real-ip` or a port in `Host` did not help a client to pass.

## Decision

- `createApp()` in `@goblin/server-kit` checks the limit for every request to `/api/tools/<slug>`, before it reads the body. All tools use the same rate limit ID, `tool-api`. A new tool needs no code or setting.
- Over the limit, the answer is `429` with `Retry-After: 60` and `{ "code": "RATE_LIMITED", "message", "retryAfterSeconds": 60 }`. 60 seconds is the full window, because the SDK does not return the time that is left.
- Health and cron routes are not checked.
- When the check fails, is blocked, or takes more than 1 second, the request goes through and one line is logged.
- Only the host and the client IP address go to the check. The SDK copies every header it gets, and a request with very large headers could make the check fail and so skip the limit.
- The rule is recorded in the [runbook](../../DEPLOY_RUNBOOK.md).

## Alternatives

- **Keep the WAF rule on `/api/`:** no body and no `Retry-After`.
- **Upstash Redis:** gives the exact time that is left, but adds a vendor.
- **Vercel Pro:** more rules, but the WAF `429` still has no body.

## Consequences

- A refused request now reaches the function and costs a short run. ADR 0002 avoided this.
- Every tool request waits for the check.
- The limit depends on a rule outside the repo. Without the rule, or with the key `ip`, the API works but the limit does not. The runbook has the command to check it.
- The type comments of the SDK still call the function experimental, and the header key is not documented. The CLI help says that on Pro, header keys need a Priority project. If Vercel stops accepting the key, the limit stops without an error. Repeat the runbook check after an SDK upgrade or a plan change.
- The client key is made from the IP address and the rate limit ID. A person who knows the IP address of another client could use up its limit through the public check URL. `RATE_LIMIT_SECRET` in Production prevents this; the SDK adds it to the key.
- On a protected preview deployment the check fails, so the limit does not work there, unless "Protection Bypass for Automation" is on for the project.
