# Agent trial

Runs fixed tasks with Claude Code (Haiku) against production and records the cost. Run from the repo.
The agent reads the guides from production, so `baseline` is valid only before the new guides are deployed.

```sh
git worktree add "$HOME/goblin-baseline" be2cda8
node scripts/agentTrial.mjs --variant baseline --skill-dir "$HOME/goblin-baseline" --out /tmp/trial
node scripts/agentTrial.mjs --variant a --skill-dir . --out /tmp/trial
node scripts/agentTrial.mjs --variant ab --skill-dir . --out /tmp/trial
node scripts/agentTrial.mjs --variant ab --skill-dir . --group extra --out /tmp/trial
node scripts/agentTrial.mjs --variant no-skill --skill-dir none --task ac6-no-skill --out /tmp/trial
node scripts/agentTrial.mjs --self-check
```

- `--variant a` copies the skill of `--skill-dir` to a temp folder, without `scripts/`, and makes
  step 3 of `SKILL.md` name the guide's `curl` command.
- Without `--task`, the `--group` runs: `tool` (default, 7 tasks) or `extra` (4). `ac6-no-skill`
  runs only with `--skill-dir none`.
- Correct: `pass` exits 0 in the run's folder, the folder holds no symlink, and `site`
  (`contacted`, `not-contacted`) and `api` (`called`, `not-called`) match. `pass` never writes files.
- Output: `<out>/<variant>.jsonl`, `.md` and `raw/`. `--out` must be outside the repo and outside
  what the agent can write.
- Columns: `site` = a command or URL named the site; `API` = a tool call (also a file it wrote) named `/api/tools/` or ran `sh …goblin.sh`;
  `denied` = tool calls that the permission system refused.
- Limits of the agent: sandbox, network only to the site and the Vercel blob host, no reads outside
  its folder except the skill, few environment variables, 5 minutes per run.
