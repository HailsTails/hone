# Contributing

Hone is maintained by one person in their own time. No response time is promised for issues, pull requests or questions. Open one if it helps you; it may wait.

To report a security problem, follow [SECURITY.md](SECURITY.md). Do not open an issue.

## What Hone aims for

Hone's friction is intentional. [The spirit of the rules](rules/SPIRIT.md) says why: each rule makes the path of least resistance the good one, and a finding is a signal about the design around the line it names. A change to Hone keeps that friction and keeps the cost of each choice visible.

Hone's customer is a tech lead and their engineers, and the AI agents working for them, adopting Hone on a large existing repository. It is built for a well-intentioned engineer on a team whose review culture holds each other to account. A change should serve that team:

- **Meet a codebase where it is.** Existing code almost always holds debt, and it can be hard to pay. A team declares how it treats each check: not adopted, adopted with its engine not run, or held as debt ([the declared states](rules/SPIRIT.md#not-adopted-not-run-held-as-debt-escaped)). It chooses which run assesses forfeiture, or holds debt to its counts with `no-new-findings` while it starts ([ADOPTING.md](ADOPTING.md#5-run-the-check) step 5). A new feature fits codebases in each of those states, not only a clean one.
- **Keep the trade-off visible.** Deferring a cost is allowed. Hiding it is not. A debt record shows what is owed. Touching its file forfeits it, or under `no-new-findings` holds it to its count, so the change that touches the file pays it or at least adds none. A run that leaves something to another run says so in its report, and its verdict is a partial assessment. A new option leaves the same trail.
- **Make the unthinking path face the friction.** An agent, or an engineer in a hurry, meets the finding and makes a conscious choice: fix the cause, or write a record that does the reasoning. A record is more work than the fix ([records](rules/records.md)). The tool writes only debt; the check's forfeiture decides whether it holds. Every record that needs an owner's reason is written by the person or agent who gives it.
- **Be a platform.** A team chooses which checks to adopt and adds its own rule sets ([docs/extending.md](docs/extending.md)). The core names no check and no engine.
- **Read the team's own tools as they are.** An adopter's ESLint or Oxlint config is read as native exceptions Hone reports, never as a waiver. Another tool's setting, such as a test runner's coverage `exclude`, waives no Hone rule.

## What Hone does not aim for

- **Silencing out of sight.** No escape at a site, no option that quietly drops a finding, and no ignore or override taken as an answer. A change to scope shows in `hone.config.json`, and an escape at a site is the one [declared state](rules/SPIRIT.md#not-adopted-not-run-held-as-debt-escaped) Hone refuses.
- **Cutting rigour for convenience.** A rule is not loosened, and a check not narrowed, because its findings are many or its fix is large. Large debt is held as debt and paid down.
- **Friction aimed at people who don't care.** Hone does not try to stop someone set on getting around it. A config change, such as a global `exclude` of a mock server, shows in the pull request, and review catches it. Friction that points at no design signal is a cost, not a feature.
- **Choosing a team's checks for it.** Only a listed check runs, so a new check in a later Hone never turns a run red by itself. A tightened check arrives as a new edition, the default only in a major release.

An issue or pull request that adds a feature says which of the declared states it serves, what it keeps visible, and how the unthinking path meets it.

## Set up

Hone uses pnpm through corepack, and a Node version that `engines.node` in [package.json](package.json) allows.

```bash
corepack enable
corepack pnpm install --frozen-lockfile
```

## Check your change

```bash
corepack pnpm run check
corepack pnpm run self-check --target origin/main --typed-checks elsewhere
```

`check` runs the type check, the oxfmt formatting check and the tests; `format` writes the formatting. `self-check` runs the checks Hone selects for itself on this repository against the base revision. It leaves the checks that read types to CI, so it needn't wait for the type checker; drop `--typed-checks elsewhere` to run them too.

If you change how the package is built or what it ships, also run:

```bash
corepack pnpm run build-package
corepack pnpm run package-determinism
corepack pnpm run install-proof
corepack pnpm run pack-package
```

## House rules

- No code comments. Names and types carry the meaning.
- Strict typing. No `any`, and no casts that hide a type error.
- Do not add or change an exemption, a carve-out, an authorised location or an exception record without the owner's agreement. If a check fails, fix the code.
- Write prose in plain English with short sentences.

## Pull requests

Pull requests are squash-merged by title, so the title must be a Conventional Commit, for example `fix: report the right line`. The pull request template says what to include.
