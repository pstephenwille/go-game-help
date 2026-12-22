export const AGA_RULES_ADDRESS =
  "https://www.usgo.org/content.aspx?page_id=86&club_id=454497";

const KEPT_ADDRESS_MARK = "\u0000AGA\u0000";
const MARKDOWN_LINK = /\[([^\]]+)\]\([^)]*\)/g;
const ANY_ADDRESS = /(https?:\/\/|www\.)\S+/g;
const STRONG = /(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g;
const EMPHASIS = /(?<![\w*])([*_])(?=\S)(.+?)(?<=\S)\1(?![\w*])/g;
const HEADING_MARK = /^#{1,6}\s+/gm;
const CODE_TICK = /`/g;
const RUN_OF_SPACES = / {2,}/g;

/** The panel shows answers as text, and the only link Help may give is the AGA's rules. */
export function asPlainText(answer: string): string {
  return answer
    .replaceAll(AGA_RULES_ADDRESS, KEPT_ADDRESS_MARK)
    .replace(MARKDOWN_LINK, "$1")
    .replace(ANY_ADDRESS, "")
    .replace(STRONG, "$2")
    .replace(EMPHASIS, "$2")
    .replace(HEADING_MARK, "")
    .replace(CODE_TICK, "")
    .replace(RUN_OF_SPACES, " ")
    .replaceAll(KEPT_ADDRESS_MARK, AGA_RULES_ADDRESS)
    .trim();
}
