import { parse } from "@babel/parser";
import type { CallExpression, Expression, Node, Statement } from "@babel/types";
import type { SourceFile } from "./help-sources.ts";

interface Found {
  role?: string;
  name: string;
}

interface Scope {
  declared: Map<string, Node>;
  bound: Map<string, string>;
}

const NAMES_A_SITUATION = /^(after|before|in|on|once|when|while)\b/i;
const PASSAGE_BREAK = "\n\n";
const UNKNOWN_PART = "…";
const MOST_NESTED_HELPERS = 4;
const FINDERS_BY_TEXT = new Set(["getByText", "getByLabel", "getByLabelText"]);
const PRESSES = new Set(["click", "dblclick", "tap", "check"]);
const FILLS_IN = new Set(["fill", "selectOption", "selectOptions", "type"]);
const TEST_CALLS = new Set(["test", "it"]);
const PATTERN_SYNTAX = /[[\](){}*+?|\\]/;
const OPTIONAL_GROUP = /\([^()]*\)\?/g;
const SAME_ELEMENT_CALLS = new Set(["query", "elements", "element", "first", "last", "nth"]);
const ABSENT_MATCHERS = new Set(["toBeNull", "toBeInTheDocument", "toBeVisible"]);
const STATE_MATCHERS: Record<string, [string, string]> = {
  toBeDisabled: ["is disabled", "is enabled"],
  toBeEnabled: ["is enabled", "is disabled"],
  toBeChecked: ["is chosen", "isn't chosen"],
};
/** A visitor says "option" and "field", not the accessibility roles the tests find them by. */
const VISITOR_WORDS: Record<string, string> = {
  radio: "option",
  textbox: "field",
  alertdialog: "dialog",
  menuitem: "menu item",
};
const ENDS_A_SENTENCE = /[.!?…]$/;

/**
 * Help reads what a person presses, fills in and sees, not the test code around it,
 * so it can't repeat code, test data or how the site works inside.
 */
export function digestedSiteTest(file: SourceFile, shared: Map<string, Node> = new Map()): SourceFile {
  const program = parsed(file);
  const declared = new Map([...shared, ...declarationsIn(program.body)]);
  const passages = testsIn(program.body, [], { declared, bound: new Map() });
  return { path: file.path, text: passages.join(PASSAGE_BREAK) };
}

/** Helpers such as point() live in the site's support files, so every file's declarations are shared. */
export function digestedSiteTests(files: SourceFile[]): SourceFile[] {
  const shared = new Map(files.flatMap((file) => [...declarationsIn(parsed(file).body)]));
  return files.map((file) => digestedSiteTest(file, shared)).filter((digest) => digest.text !== "");
}

function parsed(file: SourceFile) {
  return parse(file.text, {
    sourceType: "module",
    plugins: ["typescript", "jsx"],
  }).program;
}

function declarationsIn(statements: Statement[]): Map<string, Node> {
  const declared = new Map<string, Node>();
  for (const statement of statements) {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (declaration?.type === "FunctionDeclaration" && declaration.id) {
      declared.set(declaration.id.name, declaration);
    }
    if (declaration?.type === "VariableDeclaration") {
      for (const variable of declaration.declarations) {
        if (variable.id.type === "Identifier" && variable.init) {
          declared.set(variable.id.name, variable.init);
        }
      }
    }
  }
  return declared;
}

function testsIn(statements: Statement[], headings: string[], scope: Scope): string[] {
  return statements.flatMap((statement) => {
    if (statement.type !== "ExpressionStatement") return [];
    const call = statement.expression;
    if (call.type !== "CallExpression") return [];
    const kind = testCallKind(call);
    const title = call.arguments[0] && textOf(call.arguments[0], scope);
    const body = lastFunctionBody(call);
    if (!kind || title === undefined || !body) return [];
    if (kind === "describe") return testsIn(body, [...headings, title], scope);
    const heading = asSentence(joinedHeadings([...headings, title]));
    const steps = stepsIn(body, scope, 0).map((step) => `- ${step}`);
    return [[heading, ...steps].join("\n")];
  });
}

function testCallKind(call: CallExpression): "test" | "describe" | undefined {
  const callee = call.callee;
  if (callee.type === "Identifier") {
    if (TEST_CALLS.has(callee.name)) return "test";
    if (callee.name === "describe") return "describe";
  }
  if (
    callee.type === "MemberExpression" &&
    callee.object.type === "Identifier" &&
    callee.object.name === "test" &&
    callee.property.type === "Identifier" &&
    callee.property.name === "describe"
  ) {
    return "describe";
  }
  return undefined;
}

function lastFunctionBody(call: CallExpression): Statement[] | undefined {
  const callback = call.arguments.findLast((argument) => argument.type === "ArrowFunctionExpression" || argument.type === "FunctionExpression");
  if (!callback) return undefined;
  return bodyStatements(callback);
}

function bodyStatements(fn: Node): Statement[] | undefined {
  if (fn.type !== "ArrowFunctionExpression" && fn.type !== "FunctionExpression" && fn.type !== "FunctionDeclaration") {
    return undefined;
  }
  if (fn.body.type === "BlockStatement") return fn.body.body;
  return [{ type: "ExpressionStatement", expression: fn.body } as Statement];
}

function stepsIn(statements: Statement[], scope: Scope, depth: number): string[] {
  return statements.flatMap((statement) => stepsOf(statement, scope, depth));
}

function stepsOf(statement: Statement, scope: Scope, depth: number): string[] {
  switch (statement.type) {
    case "ExpressionStatement":
      return stepsOfExpression(statement.expression, scope, depth);
    case "BlockStatement":
      return stepsIn(statement.body, scope, depth);
    case "ForOfStatement":
    case "ForStatement":
    case "WhileStatement":
      return stepsOf(statement.body, scope, depth);
    case "IfStatement":
      return [...stepsOf(statement.consequent, scope, depth), ...(statement.alternate ? stepsOf(statement.alternate, scope, depth) : [])];
    case "VariableDeclaration":
      return statement.declarations.flatMap((variable) => (variable.init ? stepsOfExpression(variable.init, scope, depth) : []));
    case "ReturnStatement":
      return statement.argument ? stepsOfExpression(statement.argument, scope, depth) : [];
    default:
      return [];
  }
}

function stepsOfExpression(expression: Node, scope: Scope, depth: number): string[] {
  const unwrapped = expression.type === "AwaitExpression" ? expression.argument : expression;
  if (unwrapped.type !== "CallExpression") return [];
  const expected = expectedSubject(unwrapped);
  if (expected) {
    const found = foundBy(expected, scope, depth);
    return found ? [expectation(unwrapped, found)] : [];
  }
  const callee = unwrapped.callee;
  if (callee.type === "MemberExpression" && callee.property.type === "Identifier") {
    const action = callee.property.name;
    const found = foundBy(callee.object, scope, depth);
    if (found && PRESSES.has(action)) return [sentence("Press", found)];
    if (found && FILLS_IN.has(action)) return [sentence("Fill in", found)];
    return [];
  }
  const helper = helperCalled(unwrapped, scope, depth);
  const helperSteps = helper ? stepsIn(helper.statements, helper.scope, depth + 1) : [];
  if (helperSteps.length > 0) return helperSteps;
  const handed = unwrapped.arguments.map((argument) => foundBy(argument, scope, depth)).find((found) => found !== undefined);
  return helper && handed ? [sentence("Press", handed)] : [];
}

function expectation(assertion: CallExpression, found: Found): string {
  const callee = assertion.callee;
  if (callee.type !== "MemberExpression" || callee.property.type !== "Identifier") {
    return sentence("The site shows", found);
  }
  const matcher = callee.property.name;
  const negated = callee.object.type === "MemberExpression" && callee.object.property.type === "Identifier" && callee.object.property.name === "not";
  const [expectedLength] = assertion.arguments;
  const absent =
    (ABSENT_MATCHERS.has(matcher) && (negated || matcher === "toBeNull")) ||
    (matcher === "toHaveLength" && expectedLength?.type === "NumericLiteral" && expectedLength.value === 0);
  if (absent) return sentence("The site doesn't show", found);
  const states = STATE_MATCHERS[matcher];
  if (states) {
    const state = negated ? states[1] : states[0];
    return `${capitalized(described(found))} ${state}.`;
  }
  return sentence("The site shows", found);
}

function expectedSubject(call: CallExpression): Node | undefined {
  let current: Node = call;
  while (current.type === "CallExpression" || current.type === "MemberExpression") {
    if (current.type === "CallExpression") {
      if (isExpect(current.callee)) return current.arguments[0];
      current = current.callee;
    } else {
      current = current.object;
    }
  }
  return undefined;
}

function isExpect(callee: Node): boolean {
  if (callee.type === "Identifier") return callee.name === "expect";
  return (
    callee.type === "MemberExpression" &&
    callee.object.type === "Identifier" &&
    callee.object.name === "expect" &&
    callee.property.type === "Identifier" &&
    callee.property.name === "element"
  );
}

function foundBy(node: Node | undefined, scope: Scope, depth: number): Found | undefined {
  if (!node) return undefined;
  const unwrapped = node.type === "AwaitExpression" ? node.argument : node;
  if (unwrapped.type !== "CallExpression") return undefined;
  const callee = unwrapped.callee;
  if (callee.type === "MemberExpression" && callee.property.type === "Identifier") {
    const finder = callee.property.name;
    const [first, second] = unwrapped.arguments;
    if (finder === "getByRole" && first) {
      const name = nameOption(second, scope);
      const role = textOf(first, scope);
      return name === undefined ? undefined : { role, name };
    }
    if (FINDERS_BY_TEXT.has(finder) && first) {
      const name = textOf(first, scope);
      return name === undefined ? undefined : { name };
    }
    if (SAME_ELEMENT_CALLS.has(finder)) return foundBy(callee.object, scope, depth);
    return undefined;
  }
  const helper = helperCalled(unwrapped, scope, depth);
  const returned = helper?.statements.at(-1);
  if (!helper || !returned) return undefined;
  if (returned.type === "ReturnStatement") {
    return foundBy(returned.argument ?? undefined, helper.scope, depth + 1);
  }
  if (returned.type === "ExpressionStatement") {
    return foundBy(returned.expression, helper.scope, depth + 1);
  }
  return undefined;
}

function helperCalled(call: CallExpression, scope: Scope, depth: number): { statements: Statement[]; scope: Scope } | undefined {
  if (depth >= MOST_NESTED_HELPERS || call.callee.type !== "Identifier") return undefined;
  const helper = scope.declared.get(call.callee.name);
  const statements = helper && bodyStatements(helper);
  if (!helper || !statements || !("params" in helper)) return undefined;
  const bound = new Map<string, string>();
  helper.params.forEach((parameter, index) => {
    const argument = call.arguments[index];
    const value = argument && textOf(argument, scope);
    if (parameter.type === "Identifier" && value !== undefined) {
      bound.set(parameter.name, value);
    }
  });
  return { statements, scope: { declared: scope.declared, bound } };
}

function nameOption(node: Node | undefined, scope: Scope): string | undefined {
  const options = resolved(node, scope);
  if (options?.type !== "ObjectExpression") return undefined;
  for (const property of options.properties) {
    if (property.type === "ObjectProperty" && property.key.type === "Identifier" && property.key.name === "name") {
      return textOf(property.value, scope);
    }
  }
  return undefined;
}

function resolved(node: Node | undefined, scope: Scope): Node | undefined {
  if (node?.type !== "Identifier") return node;
  return scope.declared.get(node.name);
}

function textOf(node: Node, scope: Scope): string | undefined {
  if (node.type === "Identifier") {
    const bound = scope.bound.get(node.name);
    if (bound !== undefined) return bound;
    const declared = scope.declared.get(node.name);
    return declared && declared !== node ? textOf(declared, scope) : undefined;
  }
  switch (node.type) {
    case "StringLiteral":
      return node.value;
    case "NumericLiteral":
      return String(node.value);
    case "RegExpLiteral":
      return plainWords(node.pattern);
    case "TemplateLiteral":
      return node.quasis
        .map((quasi, index) => {
          const expression = node.expressions[index] as Expression | undefined;
          const part = expression ? (textOf(expression, scope) ?? UNKNOWN_PART) : "";
          return `${quasi.value.cooked ?? ""}${part}`;
        })
        .join("");
    case "TSAsExpression":
      return textOf(node.expression, scope);
    case "NewExpression": {
      const [pattern] = node.arguments;
      const isRegExp = node.callee.type === "Identifier" && node.callee.name === "RegExp";
      const text = isRegExp && pattern ? textOf(pattern, scope) : undefined;
      return text === undefined ? undefined : plainWords(text);
    }
    default:
      return undefined;
  }
}

function plainWords(pattern: string): string | undefined {
  const words = pattern
    .replace(OPTIONAL_GROUP, "")
    .replace(/^\^/, "")
    .replace(/\$$/, "")
    .replace(/\\([.?!'"/-])/g, "$1");
  return PATTERN_SYNTAX.test(words) ? undefined : words;
}

/** Each step reads as a sentence a person could say, so an answer that repeats one still reads well. */
function sentence(start: string, found: Found): string {
  const thing = described(found);
  const stop = found.role || !ENDS_A_SENTENCE.test(found.name) ? "." : "";
  return `${start} ${thing}${stop}`;
}

function described({ role, name }: Found): string {
  if (!role) return `"${name}"`;
  return `the "${name}" ${VISITOR_WORDS[role] ?? role}`;
}

/** Answers repeat test names word for word, so each heading reads as a sentence. */
/** Help copies headings into its answers, so a situation such as "On a phone" and a subject such as "White's answer" must read as one sentence. */
function joinedHeadings(headings: string[]): string {
  return headings
    .map((heading) => (NAMES_A_SITUATION.test(heading) ? uncapitalized(heading) : heading))
    .reduce((sentence, heading, index) => {
      const previousIsSituation = NAMES_A_SITUATION.test(headings[index - 1] ?? "");
      return `${sentence}${previousIsSituation ? ", " : " "}${heading}`;
    });
}

function asSentence(text: string): string {
  const stop = ENDS_A_SENTENCE.test(text) ? "" : ".";
  return `${capitalized(text)}${stop}`;
}

function uncapitalized(text: string): string {
  return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

function capitalized(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}
