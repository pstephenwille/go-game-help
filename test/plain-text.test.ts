import { describe, expect, test } from "vitest";
import { asPlainText } from "../src/plain-text.ts";

const AGA_RULES = "https://www.usgo.org/content.aspx?page_id=86&club_id=454497";

describe("An answer shown as plain text", () => {
  test("loses bold and italic markers, keeping their words", () => {
    expect(
      asPlainText("Press **Cancel Challenge**, then _wait_ or __leave__ *it*."),
    ).toBe("Press Cancel Challenge, then wait or leave it.");
  });

  test("loses heading markers and inline code ticks", () => {
    expect(asPlainText("## Canceling\nPress `Cancel Challenge`.")).toBe(
      "Canceling\nPress Cancel Challenge.",
    );
  });

  test("keeps a list as plain lines", () => {
    expect(
      asPlainText("1. Press **Menu**\n2. Press Sign out\n- or close the tab"),
    ).toBe("1. Press Menu\n2. Press Sign out\n- or close the tab");
  });

  test("keeps a link's words, not the link", () => {
    expect(
      asPlainText("See [Your Games](https://go.swille.site/) for it."),
    ).toBe("See Your Games for it.");
  });

  test("keeps the line pointing to the AGA rules whole", () => {
    const line = `The full rules are at the American Go Association: ${AGA_RULES}`;

    expect(asPlainText(line)).toBe(line);
  });

  test("leaves out any other address", () => {
    expect(
      asPlainText("Read https://example.com/rules or www.example.com today."),
    ).toBe("Read or today.");
  });

  test("keeps words with underscores or stars that aren't markers", () => {
    expect(asPlainText("A 9×9 Board scores 5 * 2 points")).toBe(
      "A 9×9 Board scores 5 * 2 points",
    );
  });
});
