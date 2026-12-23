import { describe, expect, test } from "vitest";
import { digestedSiteTest, digestedSiteTests } from "../src/site-test-digest.ts";

function digestOf(text: string): string {
  return digestedSiteTest({ path: "test/challenges.test.tsx", text }).text;
}

describe("A site test file, digested for Help", () => {
  describe("each test", () => {
    test("becomes a passage headed by its name", () => {
      const digest = digestOf(`
test("a Challenge is 19×19 unless the Player chooses another size", async () => {});
test("a friend sees the Board Size before accepting", async () => {});
`);

      expect(digest).toBe("A Challenge is 19×19 unless the Player chooses another size.\n\nA friend sees the Board Size before accepting.");
    });

    test("gets no second period when its name ends with a quoted sentence", () => {
      const digest = digestOf(`
test('the Opponent is named in the message "Ada passed."', async () => {});
`);

      expect(digest).toBe('The Opponent is named in the message "Ada passed."');
    });

    test("is headed by a sentence naming the situation and the subject around it", () => {
      const digest = digestOf(`
describe("In a real Game", () => {
  describe("White's answer to Black's proposal", () => {
    test("can dispute it", async () => {});
  });
});
`);

      expect(digest).toBe("In a real Game, White's answer to Black's proposal can dispute it.");
    });

    test("reads as one sentence when one situation is inside another", () => {
      const digest = digestOf(`
describe("In a real Game", () => {
  describe("After a Dispute", () => {
    test("Black has the next Turn", async () => {});
  });
});
`);

      expect(digest).toBe("In a real Game, after a Dispute, Black has the next Turn.");
    });

    test("starts with a capital when its only heading is a subject", () => {
      const digest = digestOf(`
describe("the switch on Profile", () => {
  test("turns Notifications on", async () => {});
});
`);

      expect(digest).toBe("The switch on Profile turns Notifications on.");
    });
  });

  describe("each step a person takes", () => {
    test("names what they press, by its role and name", () => {
      const digest = digestOf(`
test("challenging a friend gives a link", async () => {
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await page.getByText("13×13").click();
});
`);

      expect(digest).toBe('Challenging a friend gives a link.\n- Press the "Challenge a friend" button.\n- Press "13×13".');
    });

    test("names the field they fill in", () => {
      const digest = digestOf(`
test("a Player signs in", async () => {
  await page.getByLabel("Email").fill(email);
});
`);

      expect(digest).toBe('A Player signs in.\n- Fill in "Email".');
    });
  });

  describe("each thing the site shows", () => {
    test("is quoted, whether found by text, label or role", () => {
      const digest = digestOf(`
test("challenging a friend gives a link", async () => {
  await expect.element(page.getByLabelText("Link for your friend")).toHaveValue(link);
  await expect.element(page.getByText("A 9×9 Game")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
});
`);

      expect(digest).toBe(
        'Challenging a friend gives a link.\n- The site shows "Link for your friend".\n- The site shows "A 9×9 Game".\n- The site shows the "Accept" button.',
      );
    });

    test("is quoted when the file's own helper looks for it", () => {
      const digest = digestOf(`
async function expectText(text) {
  await expect.element(page.getByText(text)).toBeVisible();
}
const passButton = () => page.getByRole("button", { name: "Pass" });
const point = (column, row, state) =>
  page.getByRole("button", { name: \`Column \${column}, row \${row}, \${state}\` });

test("a Black Stone cannot be chosen as dead in practice", async () => {
  await passButton().click();
  await point(5, 5, "black stone").click();
  await expectText("Only your Opponent's Stones can be marked dead.");
});
`);

      expect(digest).toBe(
        'A Black Stone cannot be chosen as dead in practice.\n- Press the "Pass" button.\n- Press the "Column 5, row 5, black stone" button.\n- The site shows "Only your Opponent\'s Stones can be marked dead."',
      );
    });

    test("is quoted from the file's constants", () => {
      const digest = digestOf(`
const YOUR_TURN = "It's your turn.";
const EMPTY_CENTER = { name: "Column 5, row 5, empty" };
const CREATORS_NAME = "Ada.Lovelace";

test("two Players play", async () => {
  await creator.getByRole("button", EMPTY_CENTER).click();
  await expect(friend.getByText(YOUR_TURN)).toBeVisible();
  await expect(friend.getByText(\`against \${CREATORS_NAME}.\`)).toBeVisible();
});
`);

      expect(digest).toBe(
        'Two Players play.\n- Press the "Column 5, row 5, empty" button.\n- The site shows "It\'s your turn."\n- The site shows "against Ada.Lovelace."',
      );
    });

    test("is quoted from a pattern by its plain words", () => {
      const digest = digestOf(`
test("after both pass", async () => {
  await expect.element(page.getByText(/^Both sides passed/)).toBeVisible();
});
`);

      expect(digest).toBe('After both pass.\n- The site shows "Both sides passed".');
    });
  });

  describe("a thing shown in one section of a page", () => {
    test("is said to be under that section's heading", () => {
      const digest = digestOf(`
const pendingChallenges = () => page.getByRole("region", { name: "Pending Challenges" });
test("the message sits under Games", async () => {
  await expect.element(page.getByRole("region", { name: "Games" }).getByText("You have no Games yet.")).toBeVisible();
  await expect.element(pendingChallenges().getByText("You have no Games yet.")).not.toBeInTheDocument();
  await page.getByRole("region", { name: "Games" }).getByRole("button", { name: "Challenge a friend" }).click();
});
`);

      expect(digest).toBe(
        [
          "The message sits under Games.",
          '- The site shows "You have no Games yet." under "Games".',
          '- The site doesn\'t show "You have no Games yet." under "Pending Challenges".',
          '- Press the "Challenge a friend" button under "Games".',
        ].join("\n"),
      );
    });
  });

  describe("what the test expects of it", () => {
    test("says when it must not be there, disabled, enabled or chosen", () => {
      const digest = digestOf(`
test("choosing a size", async () => {
  await expect.element(page.getByText("Saved.")).not.toBeInTheDocument();
  expect(page.getByRole("button", { name: "Undo" }).query()).toBeNull();
  expect(page.getByRole("button", { name: /stone/ }).elements()).toHaveLength(0);
  await expect.element(page.getByRole("button", { name: "Start over" })).toBeDisabled();
  await expect.element(page.getByRole("button", { name: "Score" })).toBeEnabled();
  await expect.element(page.getByRole("radio", { name: "19×19" })).toBeChecked();
  await expect.element(page.getByRole("radio", { name: "9×9" })).not.toBeChecked();
});
`);

      expect(digest).toBe(
        [
          "Choosing a size.",
          '- The site doesn\'t show "Saved."',
          '- The site doesn\'t show the "Undo" button.',
          '- The site doesn\'t show the "stone" button.',
          '- The "Start over" button is disabled.',
          '- The "Score" button is enabled.',
          '- The "19×19" option is chosen.',
          '- The "9×9" option isn\'t chosen.',
        ].join("\n"),
      );
    });
  });

  describe("the words it uses for each kind of thing", () => {
    test("are the ones a visitor would use", () => {
      const digest = digestOf(`
test("filling in a Profile", async () => {
  await page.getByRole("textbox", { name: "Player Name" }).fill(name);
  await expect.element(page.getByRole("alertdialog", { name: "Resign?" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Help" }).click();
  await expect.element(page.getByRole("columnheader", { name: "Komi" })).toBeVisible();
});
`);

      expect(digest).toBe(
        [
          "Filling in a Profile.",
          '- Fill in the "Player Name" field.',
          '- The site shows the "Resign?" dialog.',
          '- Press the "Help" menu item.',
          '- The site shows the "Komi" column heading.',
        ].join("\n"),
      );
    });
  });

  describe("a test repeated for several examples", () => {
    test("becomes a passage for each example, named with the example's values", () => {
      const digest = digestOf(`
test.each([
  [13, "13×13"],
  [19, "19×19"],
])("Board Size %i is shown as %s", async (boardSize, label) => {
  await expect.element(page.getByText(label)).toBeVisible();
});
`);

      expect(digest).toBe(
        'Board Size 13 is shown as 13×13.\n- The site shows "13×13".\n\nBoard Size 19 is shown as 19×19.\n- The site shows "19×19".',
      );
    });

    test("reads examples whose values have names", () => {
      const digest = digestOf(`
test.each([
  { moves: [pass(1)], text: "Ada passed." },
  { moves: [resignation(1)], text: "Ada resigned." },
])("the Opponent is named in $text", async ({ moves, text }) => {
  setGame(...moves);
  await expect.element(page.getByText(text)).toBeVisible();
});
`);

      expect(digest).toBe(
        'The Opponent is named in Ada passed.\n- The site shows "Ada passed."\n\nThe Opponent is named in Ada resigned.\n- The site shows "Ada resigned."',
      );
    });

    test("becomes one passage when its examples look the same to a visitor", () => {
      const digest = digestOf(`
test.each([
  { moves: [resignation(1)], text: "Ada resigned." },
  { moves: [first, second, resignation(3)], text: "Ada resigned." },
])("the Opponent is named in $text", async ({ moves, text }) => {
  await expect.element(page.getByText(text)).toBeVisible();
});
`);

      expect(digest).toBe('The Opponent is named in Ada resigned.\n- The site shows "Ada resigned."');
    });

    test("is headed by the describe blocks around it", () => {
      const digest = digestOf(`
describe("In a real Game", () => {
  test.each([[13]])("Board Size %i shows its Star Points", async (boardSize) => {});
});
`);

      expect(digest).toBe("In a real Game, Board Size 13 shows its Star Points.");
    });
  });

  describe("steps repeated in a loop", () => {
    test("are written out for each thing the loop goes through", () => {
      const digest = digestOf(`
test("a Game shows how each Score was reached", async () => {
  for (const row of ["Black 2 1 – 3", "White 2 1 7.5 10.5"]) {
    await expect.element(page.getByRole("row", { name: row })).toBeVisible();
  }
});
`);

      expect(digest).toBe(
        'A Game shows how each Score was reached.\n- The site shows the "Black 2 1 – 3" row.\n- The site shows the "White 2 1 7.5 10.5" row.',
      );
    });

    test("use the named values of each thing, from a list the test made earlier", () => {
      const digest = digestOf(`
test("two Players play", async () => {
  const turns = [
    { player: white, point: "Column 1, row 1" },
    { player: black, point: "Column 2, row 1" },
  ];
  for (const { player, point } of turns) {
    await player.getByRole("button", { name: \`\${point}, empty\` }).click();
  }
});
`);

      expect(digest).toBe('Two Players play.\n- Press the "Column 1, row 1, empty" button.\n- Press the "Column 2, row 1, empty" button.');
    });

    test("are written once when they look the same for everyone in the loop", () => {
      const digest = digestOf(`
test("both Players see the Board", async () => {
  for (const player of [creator, friend]) {
    await expect(player.getByText("Black's turn.")).toBeVisible();
  }
});
`);

      expect(digest).toBe('Both Players see the Board.\n- The site shows "Black\'s turn."');
    });
  });

  describe("steps a test groups under a name", () => {
    test("are listed under that name, so it's clear who does them", () => {
      const digest = digestOf(`
test("two Players play", async () => {
  await test.step("Black passes", async () => {
    await black.getByRole("button", { name: "Pass" }).click();
    await expect(black.getByText("You passed.")).toBeVisible();
  });
  await test.step("White passes in the same Round", async () => {
    await white.getByRole("button", { name: "Pass" }).click();
  });
});
`);

      expect(digest).toBe(
        [
          "Two Players play.",
          "- Black passes:",
          '  - Press the "Pass" button.',
          '  - The site shows "You passed."',
          "- White passes in the same Round:",
          '  - Press the "Pass" button.',
        ].join("\n"),
      );
    });

    test("are listed when the group hands something back to the test", () => {
      const digest = digestOf(`
test("a Challenge", async () => {
  const link = await test.step("the challenger creates a Challenge", async () => {
    await creator.getByRole("button", { name: "Create Challenge" }).click();
    return creator.getByLabel("Link for your friend").inputValue();
  });
});
`);

      expect(digest).toBe('A Challenge.\n- The challenger creates a Challenge:\n  - Press the "Create Challenge" button.');
    });

    test("leave only the name when nothing in the group can be seen", () => {
      const digest = digestOf(`
test("a Game", async () => {
  await test.step("White reloads the page", async () => {
    await white.reload();
  });
});
`);

      expect(digest).toBe("A Game.\n- White reloads the page.");
    });
  });

  describe("names a test gives to things inside it", () => {
    test("are read as the words or button they stand for", () => {
      const digest = digestOf(`
test("a Player without Games is told so", async () => {
  const noGames = "You have no Games yet.";
  const challengeButton = page.getByRole("button", { name: "Challenge a friend" });
  await expect.element(page.getByText(noGames)).toBeVisible();
  await challengeButton.click();
});
`);

      expect(digest).toBe('A Player without Games is told so.\n- The site shows "You have no Games yet."\n- Press the "Challenge a friend" button.');
    });

    test("are never mistaken for a helper's own names", () => {
      const digest = digestOf(`
const button = (label) => page.getByRole("button", { name: label });
test("a Player saves", async () => {
  const label = "Saved.";
  await button(unknownLabel).click();
  await expect.element(page.getByText(label)).toBeVisible();
});
`);

      expect(digest).toBe('A Player saves.\n- The site shows "Saved."');
    });
  });

  describe("everything else in a test", () => {
    test("is left out: fake services, data, page addresses and checks of requests", () => {
      const digest = digestOf(`
const pendingBody = { challengeId, status: "pending", boardSize: 9 };

test("a Player chooses a smaller Board", async () => {
  services.answer("POST /challenges", { ...pending, status: 201 });
  await openPage("/challenges/new", creator);
  expect(services.received("POST /challenges")[0].body).toEqual({ boardSize: 13 });
  await page.getByTestId("preview").click();
});
`);

      expect(digest).toBe("A Player chooses a smaller Board.");
    });
  });

  test("names a pattern built from text by its plain words, without optional parts", () => {
    const digest = digestOf(`
function point(column, row, contents) {
  return page.getByRole("button", {
    name: new RegExp(\`^Column \${column}, row \${row}, \${contents}(, last placed)?$\`),
  });
}
test("placing a Stone", async () => {
  await point(5, 5, "empty").click();
});
`);

    expect(digest).toBe('Placing a Stone.\n- Press the "Column 5, row 5, empty" button.');
  });

  test("counts handing what it finds to the file's own helper as pressing it", () => {
    const digest = digestOf(`
function touch(locator) {
  locator.element().dispatchEvent(new PointerEvent("click"));
}
test("touching a Point previews a Stone", async () => {
  touch(page.getByRole("button", { name: "Column 5, row 5, empty" }));
});
`);

    expect(digest).toBe('Touching a Point previews a Stone.\n- Press the "Column 5, row 5, empty" button.');
  });

  test("keeps the file's path, so its document is still titled with it", () => {
    expect(digestedSiteTest({ path: "test/play.test.tsx", text: "" }).path).toBe("test/play.test.tsx");
  });
});

describe("The site's test files, digested together", () => {
  const board = {
    path: "test/support/board.ts",
    text: `export function point(column, row, contents) {
  return page.getByRole("button", { name: \`Column \${column}, row \${row}, \${contents}\` });
}`,
  };
  const landing = {
    path: "test/landing.test.tsx",
    text: `import { point } from "./support/board.ts";
test("a visitor places a Stone", async () => {
  await point(5, 5, "empty").click();
});`,
  };

  test("use helpers from the site's support files", () => {
    expect(digestedSiteTests([board, landing])).toEqual([
      {
        path: "test/landing.test.tsx",
        text: 'A visitor places a Stone.\n- Press the "Column 5, row 5, empty" button.',
      },
    ]);
  });

  test("leave out files with no tests, such as support files", () => {
    expect(digestedSiteTests([board]).map((file) => file.path)).toEqual([]);
  });
});
