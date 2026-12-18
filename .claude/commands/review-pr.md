---
description: "Run the standing five-perspective pre-merge review on a PR: security, UX, testing, standards, acceptance."
argument-hint: <PR number>
---

Run the standing pre-merge review for PR #$ARGUMENTS, as described in REVIEWING.md.

1. **If the PR comes from outside the team, read its diff first** (`gh pr diff $ARGUMENTS`): the next steps run the PR's own code on this machine, which also hosts the phone server and the GitHub token. Then check out the PR's head branch (`gh pr checkout $ARGUMENTS`), fetch `origin/master`, install (`pnpm install --frozen-lockfile`) and build once (`pnpm build:nuxt-ui && pnpm build`) so `.output` matches the PR head.
2. Launch these five reviewer subagents **in parallel**, one per perspective, each with the prompt: "Review PR #$ARGUMENTS in this repository. Follow your instructions exactly and return your report in the required shape."
   - `review-security`
   - `review-ux`
   - `review-testing`
   - `review-standards`
   - `review-acceptance`

   If the named agent types aren't available in this session, start general-purpose subagents instead and tell each one to read and follow `.claude/agents/review-<perspective>.md`.

   The five reviewers share one working tree, so each agent file sets its own rules: nobody checks out, stashes or edits files in the repo, nobody rebuilds, only `review-testing` runs `pnpm test:e2e` (ports 3396/3398/3399), and the others use their own ports (UX 3510, security 3520).
3. Collect the five reports. The PR may merge only when **every VERDICT is PASS**. For each `blocker`: fix it on the PR branch, push, wait for CI, then re-run just the perspective(s) that blocked.
4. Post one PR comment with the results: a table with one row per perspective (verdict + the SUMMARY line), the blockers fixed (with commits), and the remaining `should-fix` / `follow-up` items. Use `gh pr comment $ARGUMENTS --body-file <file>`.
5. Report the same table back to the user. Wherever you ask them to review or try something, give a direct full-path link to each page involved (`https://<phone-server>/#/<route>` with real IDs; see "Reporting to the owner" in REVIEWING.md).
