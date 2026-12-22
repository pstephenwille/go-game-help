import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  readGlossaries,
  readSiteTests,
  toCitableDocument,
} from "../src/help-sources.ts";

describe("A source file given to the model", () => {
  const glossaryEntries = [
    "**Komi**:\nThe amount added to White's score at Game End.",
    "**Pass**:\nA Move that places no Stone.",
  ];

  test("becomes one citable document, titled with its path", () => {
    const document = toCitableDocument(
      "GLOSSARY.md",
      glossaryEntries.join("\n\n"),
    );

    expect(document.title).toBe("GLOSSARY.md");
    expect(document.citations).toEqual({ enabled: true });
  });

  test("is split into passages at blank lines, so each entry or test can be cited alone", () => {
    const document = toCitableDocument(
      "GLOSSARY.md",
      `${glossaryEntries.join("\n\n")}\n\n\n`,
    );

    expect(document.source).toEqual({
      type: "content",
      content: glossaryEntries.map((entry) => ({ type: "text", text: entry })),
    });
  });
});

describe("The site's tests, read from a go-game-fe clone", () => {
  function siteClone(files: Record<string, string>): string {
    const clone = mkdtempSync(path.join(tmpdir(), "go-game-fe-"));
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(clone, file)), { recursive: true });
      writeFileSync(path.join(clone, file), text);
    }
    return clone;
  }

  test("include every unit and end-to-end test, by path", () => {
    const clone = siteClone({
      "test/landing.test.tsx": 'test("passing gives the other side the turn")',
      "e2e/two-players.spec.ts": 'test("two Players play a Game")',
    });

    expect(readSiteTests(clone)).toEqual([
      {
        path: "e2e/two-players.spec.ts",
        text: 'test("two Players play a Game")',
      },
      {
        path: "test/landing.test.tsx",
        text: 'test("passing gives the other side the turn")',
      },
    ]);
  });

  test("leave out the site's source code and anything that isn't a test file", () => {
    const clone = siteClone({
      "src/pages.tsx": "export const pages = [];",
      "test/support/fixtures.json": "{}",
      "test/landing.test.tsx": 'test("a visitor sees an empty Board")',
      "e2e/two-players.spec.ts": 'test("two Players play a Game")',
    });

    expect(readSiteTests(clone).map((source) => source.path)).toEqual([
      "e2e/two-players.spec.ts",
      "test/landing.test.tsx",
    ]);
  });

  test("leave out packages installed inside a test folder", () => {
    const clone = siteClone({
      "test/landing.test.tsx": 'test("a visitor sees an empty Board")',
      "e2e/two-players.spec.ts": 'test("two Players play a Game")',
      "e2e/node_modules/playwright/types/test.d.ts":
        "export declare const test: unknown;",
    });

    expect(readSiteTests(clone).map((source) => source.path)).toEqual([
      "e2e/two-players.spec.ts",
      "test/landing.test.tsx",
    ]);
  });

  test("leave out the site's test of Help itself, whose made-up answers describe nothing", () => {
    const clone = siteClone({
      "test/landing.test.tsx": 'test("a visitor sees an empty Board")',
      "test/help.test.tsx":
        'const ANSWER = "Yes. On Your Games, press Cancel Challenge next to it.";',
      "e2e/two-players.spec.ts": 'test("two Players play a Game")',
    });

    expect(readSiteTests(clone).map((source) => source.path)).toEqual([
      "e2e/two-players.spec.ts",
      "test/landing.test.tsx",
    ]);
  });

  test("can't be read from a folder that isn't a go-game-fe clone, naming what is missing", () => {
    const clone = siteClone({ "test/landing.test.tsx": "" });

    expect(() => readSiteTests(clone)).toThrow(
      `${clone} has no e2e folder: is it a go-game-fe clone?`,
    );
  });
});

describe("The glossaries", () => {
  test("are the Gameplay and Players glossaries of the installed go-game-domain package", () => {
    const glossaries = readGlossaries();

    expect(glossaries.map((source) => source.path)).toEqual([
      "contexts/gameplay/GLOSSARY.md",
      "contexts/players/GLOSSARY.md",
    ]);
    expect(glossaries[0].text).toContain("**Komi**");
  });

  test("can be read from a copy of the package's glossaries, as bundled with the function", () => {
    const bundle = mkdtempSync(path.join(tmpdir(), "bundle-"));
    for (const context of ["gameplay", "players"]) {
      mkdirSync(path.join(bundle, "contexts", context), { recursive: true });
      writeFileSync(
        path.join(bundle, "contexts", context, "GLOSSARY.md"),
        `**${context}**`,
      );
    }

    expect(readGlossaries(bundle).map((source) => source.text)).toEqual([
      "**gameplay**",
      "**players**",
    ]);
  });
});
