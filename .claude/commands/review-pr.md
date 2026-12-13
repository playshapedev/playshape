---
description: Run the standing five-perspective pre-merge review on a PR (security, UX, testing, standards, acceptance). Usage: /review-pr <PR number>
argument-hint: <PR number>
---

Run the standing pre-merge review for PR #$ARGUMENTS, as described in REVIEWING.md.

1. Check out the PR's head branch locally (`gh pr checkout $ARGUMENTS`), fetch `origin/master`, and make sure dependencies are installed (`pnpm install --frozen-lockfile`).
2. Launch these five reviewer subagents **in parallel**, one per perspective, each with the prompt: "Review PR #$ARGUMENTS in this repository. Follow your instructions exactly and return your report in the required shape."
   - `review-security`
   - `review-ux`
   - `review-testing`
   - `review-standards`
   - `review-acceptance`

   If the named agent types aren't available in this session, start general-purpose subagents instead and tell each one to read and follow `.claude/agents/review-<perspective>.md`.
3. Collect the five reports. The PR may merge only when **every VERDICT is PASS**. For each `blocker`: fix it on the PR branch, push, wait for CI, then re-run just the perspective(s) that blocked.
4. Post one PR comment with the results: a table with one row per perspective (verdict + the SUMMARY line), the blockers fixed (with commits), and the remaining `should-fix` / `follow-up` items. Use `gh pr comment $ARGUMENTS --body-file <file>`.
5. Report the same table back to the user.
