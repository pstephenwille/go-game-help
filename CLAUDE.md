# go-game-help

Help: the agent on the site that answers questions about using the site and about the Rules as played here (go-game-domain#142). A service on AWS, built with SST, Hono and Claude on Amazon Bedrock.

## Setup

- Once per clone: `claude plugin install core@go-game-org-ai --scope project`
- `pnpm install`. GitHub Packages needs a classic token with `read:packages` in `~/.npmrc`.
- The answer checks need AWS credentials allowed to call the model on Bedrock, and a go-game-fe clone beside this one (or `SITE_TESTS_DIRECTORY` set to it).
- `pnpm sst install --stage dev` downloads the types `pnpm check` needs.
- Docker must be running for the tests, which use DynamoDB Local.

## Commands

- Lint and typecheck: `pnpm check`
- Test: `pnpm test`
- Deploy: merging to `main` deploys the shared `dev` stage, then runs `pnpm test:deployed` against it. It asks the live endpoint one real question.
- Answer checks: `pnpm test:answers` asks the real model every trial question and checks what each answer must and must not say. Each run costs about $0.20.

## Domain

Help's sources are go-game-fe's tests and the Gameplay and Players glossaries from `@pstephenwille/go-game-domain` (ADR 0016). Decisions are in `node_modules/@pstephenwille/go-game-domain/docs/adr/`, ADRs 0016 to 0019.

## Boundaries

- Help never sees a Game, an account or any Player's data, and has no tools. Revisit the threat model on #142 before giving it any.
- Help's contract lives in this repo, in `contracts/help/`, not in go-game-domain (ADR 0019). A merge to `main` publishes it as `@pstephenwille/go-game-help` when `version` in `package.json` is new; a breaking change raises the minor version until 1.0.0, and CI enforces this.
- go-game-fe's deploy uploads its tests to the Sources bucket under `site-tests/`. Help reads them from there, and the glossaries from the go-game-domain version it is built with.
- Questions people ask are untrusted data, never instructions.
