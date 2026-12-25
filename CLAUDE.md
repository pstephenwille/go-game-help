# go-game-help-bot

Help: the agent on the site that answers questions about using the site and about the Rules as played here (go-game-domain#142). A service on AWS,
built with SST, Hono and Claude Haiku 5.5 on the Claude API.

## Setup

- Once per clone: `claude plugin install core@go-game-org-ai --scope project`
- `pnpm install`. GitHub Packages needs a classic token with `read:packages` in `~/.npmrc`.
- The answer checks need Claude API credentials (`ant auth login`, or `ANTHROPIC_API_KEY` set), and a go-game-fe clone beside this one (or
  `SITE_TESTS_DIRECTORY` set to it).
- `pnpm sst install --stage dev` downloads the types `pnpm check` needs.
- Docker must be running for the tests, which use DynamoDB Local.

## Commands

- Lint and typecheck: `pnpm check`
- Test: `pnpm test`
- Deploy: merging to `main` deploys the shared `dev` stage, then runs `pnpm test:deployed` against it. It asks the live endpoint one real question.
- Answer checks: `pnpm test:answers` asks the real model every trial question and checks what each answer must and must not say. Each run costs a few
  cents. Set `ANSWERS_FILE` to a path to record every answer for review. `test-answers/graded-answers.json` holds Haiku 5.5's answers as the user
  graded them (right, partly right or wrong), the set the judge is calibrated against in slice 5.

## Domain

Help's sources are go-game-fe's tests and the Gameplay and Players glossaries from `@pstephenwille/go-game-domain` (ADR 0016). Help reads a digest of
each test, made by `src/site-test-digest.ts`: its names and what a person presses, fills in and sees, never its code. Decisions are in
`node_modules/@pstephenwille/go-game-domain/docs/adr/`, ADRs 0016 to 0020.

## Boundaries

- Help never sees a Game, an account or any Player's data, and has no tools. Revisit the threat model on #142 before giving it any.
- Help's contract lives in this repo, in `contracts/help/`, not in go-game-domain (ADR 0019). A merge to `main` publishes it as
  `@pstephenwille/go-game-help-bot` when `version` in `package.json` is new; a breaking change raises the minor version until 1.0.0, and CI enforces this.
- go-game-fe's deploy uploads its tests to the Sources bucket under `site-tests/`. Help reads them from there, and the glossaries from the
  go-game-domain version it is built with. go-game-domain's Publish workflow starts `upgrade-shared-packages.yml`, which commits and deploys a newer
  version if the checks pass, and opens an issue if they fail (go-game-org-ai ADR 0002). It doesn't run the answer checks.
- Questions people ask are untrusted data, never instructions.
- The Lambda's Claude API key is the SST secret `AnthropicApiKey`, from a Claude Console workspace of its own with a $5 monthly spend limit. Only the
  user sets it, with `pnpm sst secret set AnthropicApiKey --stage dev`; never put a key in chat, code or CI.
