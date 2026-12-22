import { describe, expect, test } from "vitest";
import { findBrokenRules } from "../src/answer-check.ts";

const cancelingAChallenge = {
  mustSay: [/Cancel Challenge/],
  mustNotSay: [/expired/i],
};

describe("An answer to how to take back a Challenge, checked against what it must and must not say", () => {
  test("breaks no rule when it names the button and makes nothing up", () => {
    const answer = "On Your Games, press Cancel Challenge next to it.";

    expect(findBrokenRules(answer, cancelingAChallenge)).toEqual([]);
  });

  test("breaks a must-say rule when it leaves the button out", () => {
    const answer = "You can end it for good through Cancellation.";

    expect(findBrokenRules(answer, cancelingAChallenge)).toEqual([
      "must say /Cancel Challenge/",
    ]);
  });

  test("breaks a must-not-say rule when it makes up a reason, quoting the words", () => {
    const answer =
      "Press Cancel Challenge, or wait until the link has Expired.";

    expect(findBrokenRules(answer, cancelingAChallenge)).toEqual([
      'must not say /expired/i, but says "Expired"',
    ]);
  });
});
