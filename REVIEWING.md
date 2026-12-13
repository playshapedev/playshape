# Pre-merge review

Every pull request is reviewed from five perspectives before it merges, the same way every time. Each perspective is a read-only reviewer agent defined in `.claude/agents/`:

| Perspective | Agent | Looks at |
|---|---|---|
| Security | `review-security` | Login gate, input validation, data exposure, injection, preview isolation, destructive operations, dependencies |
| UX | `review-ux` | Every new screen at phone width (390×844) and desktop: no sideways scroll, 44px targets, flows, empty/error states, labels |
| Testing | `review-testing` | Runs the suites; checks coverage of new code, test quality, flakiness and CI |
| Technical standards | `review-standards` | AGENTS.md conventions: architecture, Drizzle and migrations, Zod, TypeScript, Vue/Nuxt, docs and hygiene |
| Acceptance criteria | `review-acceptance` | Each criterion in the PR description is met and proven; scope; declared gaps |

## The review step

1. The PR description has an **Acceptance criteria** section with testable statements, each mapped to code and proof (see recent PRs for the format), plus known gaps and follow-ups.
2. CI is green.
3. In Claude Code, run **`/review-pr <number>`**. That launches the five reviewers in parallel (see `.claude/commands/review-pr.md`).
4. Each reviewer returns `VERDICT: PASS | BLOCK`, a one-line `SUMMARY`, and findings tagged `blocker`, `should-fix` or `follow-up`.
5. **Merge only when all five verdicts are PASS.** Fix blockers on the PR branch, let CI go green, and re-run the perspectives that blocked. `should-fix` items are fixed when cheap, otherwise listed as follow-ups with the rest.
6. The results go in a PR comment: one line per perspective, blockers fixed, follow-ups.
7. Merge through the PR (rebase merge; never push directly to master), then deploy the phone server with `scripts/phone-server/deploy.sh`.

Reviewers never modify tracked files, commit, push, or touch the live phone server (`playshape` service on 127.0.0.1:3210). The build is done once before the review; reviewers run tests and start their own servers on other ports.

**Who does what:** contributors write the acceptance criteria (see the PR template) and get CI green. Maintainers run `/review-pr`, fix or request fixes for blockers, merge and deploy. `/review-pr` runs the PR's own code (install, build, tests), so for a PR from outside the team, a maintainer reads the diff first.
