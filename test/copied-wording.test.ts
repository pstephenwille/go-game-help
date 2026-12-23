import { describe, expect, test } from "vitest";
import { findCopiedSentences, sentencesHelpCouldCopy } from "../src/copied-wording.ts";

const GLOSSARY = {
  path: "contexts/gameplay/GLOSSARY.md",
  text: `# Gameplay

**Pass**:
A Move that gives the Turn to the Opponent without placing a Stone.
_Avoid_: Skip

**Self-Capture**:
A Placement that would leave one of the Player's own Strings with no Liberties, even after any Capture it makes. It is illegal.
_Avoid_: Suicide`,
};

const DIGESTED_TEST = {
  path: "test/play.test.tsx",
  text: `In a real Game, after a Dispute, two Passes end the Game with every Stone still on the Board counted.
- Press the "Pass" button.
- The site shows "After the Dispute, every Stone left on the Board counts when you both pass."`,
};

const couldCopy = sentencesHelpCouldCopy([GLOSSARY], [DIGESTED_TEST]);

describe("An answer, checked for sentences copied whole from Help's sources", () => {
  test("is caught repeating a glossary definition", () => {
    const answer = "You can pass. A Move that gives the Turn to the Opponent without placing a Stone.";

    expect(findCopiedSentences(answer, couldCopy)).toEqual(["A Move that gives the Turn to the Opponent without placing a Stone"]);
  });

  test("is caught repeating a definition inside a longer sentence, whatever its capitals", () => {
    const answer = "Passing is a move that gives the turn to the opponent without placing a stone, so nothing changes.";

    expect(findCopiedSentences(answer, couldCopy)).toHaveLength(1);
  });

  test("is caught repeating a test's name", () => {
    const answer = "Two Passes end the Game with every Stone still on the Board counted.";

    expect(findCopiedSentences(answer, couldCopy)).toEqual(["two Passes end the Game with every Stone still on the Board counted"]);
  });

  test("is reported once for repeating a test's name together with its situation", () => {
    const answer = "In a real Game, after a Dispute, two Passes end the Game with every Stone still on the Board counted.";

    expect(findCopiedSentences(answer, couldCopy)).toEqual([
      "In a real Game, after a Dispute, two Passes end the Game with every Stone still on the Board counted",
    ]);
  });

  test("may explain a definition in its own words", () => {
    const answer = "Press Pass to skip placing a Stone. It is then your Opponent's Turn.";

    expect(findCopiedSentences(answer, couldCopy)).toEqual([]);
  });

  test("may quote a message the site shows", () => {
    const answer = 'The site shows "After the Dispute, every Stone left on the Board counts when you both pass."';

    expect(findCopiedSentences(answer, couldCopy)).toEqual([]);
  });

  test("may share a sentence too short to say another way", () => {
    expect(findCopiedSentences("It is illegal.", couldCopy)).toEqual([]);
  });
});
