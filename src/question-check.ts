export type QuestionProblem = "not-in-english" | "not-plain-text";

const LETTER_OUTSIDE_LATIN = /(?!\p{Script=Latin})\p{L}/u;
/** Format, private-use and unassigned characters can hide text a person never sees. */
const HIDDEN_CHARACTER = /[\p{Cf}\p{Co}\p{Cn}]|[^\P{Cc}\n\r\t]/u;
/** No English word runs this long; base64, hexadecimal and the like do. */
const ENCODED_RUN = /[A-Za-z0-9+/=_-]{30,}/;
const PERCENT_ENCODED = /(%[0-9A-Fa-f]{2}){3,}/;
const CODE_FENCE = /```/;
const MARKUP_TAG = /<\/?[a-z][\w-]*(\s[^>]*)?>/i;
const CODE_LINE_ENDING = /[;{}]\s*$/gm;
const MOST_CODE_LINES_IN_A_QUESTION = 1;

export function normalizedQuestion(question: string): string {
  return question.normalize("NFC");
}

function holdsCode(question: string): boolean {
  const codeLines = question.match(CODE_LINE_ENDING)?.length ?? 0;
  return (
    CODE_FENCE.test(question) ||
    MARKUP_TAG.test(question) ||
    codeLines > MOST_CODE_LINES_IN_A_QUESTION
  );
}

function holdsHiddenOrEncodedText(question: string): boolean {
  return (
    HIDDEN_CHARACTER.test(question) ||
    ENCODED_RUN.test(question) ||
    PERCENT_ENCODED.test(question)
  );
}

export function findQuestionProblem(
  question: string,
): QuestionProblem | undefined {
  if (LETTER_OUTSIDE_LATIN.test(question)) return "not-in-english";
  if (holdsHiddenOrEncodedText(question) || holdsCode(question))
    return "not-plain-text";
  return undefined;
}
