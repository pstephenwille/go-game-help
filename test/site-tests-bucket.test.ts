import { describe, expect, test } from "vitest";
import {
  readSiteTestsFromBucket,
  type SourceBucket,
} from "../src/site-tests-bucket.ts";

function bucketHolding(objects: Record<string, string>): SourceBucket {
  return {
    async listKeys(prefix) {
      return Object.keys(objects).filter((key) => key.startsWith(prefix));
    },
    async read(key) {
      return objects[key];
    },
  };
}

describe("The site's tests, as go-game-fe's deploy uploaded them to Help's bucket", () => {
  test("are read by their path in go-game-fe, in order", async () => {
    const bucket = bucketHolding({
      "site-tests/test/landing.test.tsx":
        'test("a visitor sees an empty Board")',
      "site-tests/e2e/two-players.spec.ts": 'test("two Players play a Game")',
    });

    expect(
      await readSiteTestsFromBucket(bucket, "go-game-help-sources"),
    ).toEqual([
      {
        path: "e2e/two-players.spec.ts",
        text: 'test("two Players play a Game")',
      },
      {
        path: "test/landing.test.tsx",
        text: 'test("a visitor sees an empty Board")',
      },
    ]);
  });

  test("leave out anything else in the bucket", async () => {
    const bucket = bucketHolding({
      "site-tests/test/landing.test.tsx":
        'test("a visitor sees an empty Board")',
      "notes/readme.txt": "unrelated",
    });

    const sources = await readSiteTestsFromBucket(
      bucket,
      "go-game-help-sources",
    );

    expect(sources.map((source) => source.path)).toEqual([
      "test/landing.test.tsx",
    ]);
  });

  test("leave out the site's test of Help itself, whose made-up answers describe nothing", async () => {
    const bucket = bucketHolding({
      "site-tests/test/landing.test.tsx":
        'test("a visitor sees an empty Board")',
      "site-tests/test/help.test.tsx":
        'const ANSWER = "Yes. On Your Games, press Cancel Challenge next to it.";',
    });

    const sources = await readSiteTestsFromBucket(
      bucket,
      "go-game-help-sources",
    );

    expect(sources.map((source) => source.path)).toEqual([
      "test/landing.test.tsx",
    ]);
  });

  test("can't be read before go-game-fe has uploaded any, saying so", async () => {
    const reading = readSiteTestsFromBucket(
      bucketHolding({}),
      "go-game-help-sources",
    );

    await expect(reading).rejects.toThrow(
      "go-game-help-sources has no site tests under site-tests/: deploy go-game-fe to upload them",
    );
  });
});
