import { err, ok, type Result } from "./result.js";
import { processArgumentSchema } from "./process/processArgument.js";

/** Exact stdio launcher facts, independent of command-text presentation. */
export interface ClientRegistrationCommand {
  readonly command: string;
  readonly args: readonly string[];
}

/** A remote MCP server reached over Streamable HTTP at the caller's URL text. */
export interface ClientRegistrationRemote {
  readonly url: string;
}

/** What a registration connects to: a local stdio launcher or a remote server. */
export type ClientRegistrationConnection =
  | ({ readonly transport?: "stdio" } & ClientRegistrationCommand)
  | ({ readonly transport: "http" } & ClientRegistrationRemote);

export interface ClientRegistrationCommandIssue {
  readonly kind:
    | "invalid_type"
    | "invalid_argument"
    | "empty_command"
    | "unterminated_quote"
    | "unsupported_transport"
    | "url_credentials";
  readonly message: string;
}

/**
 * Registration text separates words with ASCII spaces. Single/double quotes
 * delimit adjacent fragments, including empty arguments. Backslashes and shell
 * punctuation are literal data. Structured defaults bypass text tokenization.
 * A single word that parses as an HTTP(S) URL selects a remote server; a URL
 * anywhere after the executable remains a launcher argument.
 */
export const parseClientRegistrationConnection = (
  input: unknown,
): Result<ClientRegistrationConnection, ClientRegistrationCommandIssue> => {
  let words: readonly string[];
  if (typeof input === "string") {
    const parsed = registrationWords(input);
    if (!parsed.ok) return parsed;
    words = parsed.value;
  } else if (
    Array.isArray(input) &&
    input.every((word): word is string => typeof word === "string")
  ) {
    words = input;
  } else
    return err({
      kind: "invalid_type",
      message:
        "The registration command must be command text or string arguments.",
    });
  const [command, ...args] = words;
  if (command === undefined || command === "")
    return err({
      kind: "empty_command",
      message: "The registration command needs a nonempty executable.",
    });
  if (words.some((word) => !processArgumentSchema.safeParse(word).success))
    return err({
      kind: "invalid_argument",
      message:
        "The registration executable and arguments cannot contain NUL characters. Remove them before registering the client.",
    });
  const source = URL.parse(command);
  if (source?.protocol !== "http:" && source?.protocol !== "https:")
    return ok({ transport: "stdio", command, args });
  if (args.length > 0)
    return err({
      kind: "unsupported_transport",
      message:
        "A remote MCP server URL must be the only word of the registration command. Remove the words after the URL, or register a local launcher whose arguments include the URL.",
    });
  // Credentials in the URL would be persisted in plain client settings.
  if (source.username !== "" || source.password !== "")
    return err({
      kind: "url_credentials",
      message:
        "The remote MCP server URL contains a user name or password. Remove the credentials from the URL before registering; REA does not store them in client settings. Configure authentication in the client's own settings instead.",
    });
  // Query parameters named for secrets would be persisted the same way. Other
  // parameters (a team or mode selector) are part of the endpoint and kept.
  const secretParameters = [...source.searchParams.keys()].filter((name) =>
    SECRET_QUERY_PARAMETER.test(name),
  );
  if (secretParameters.length > 0)
    return err({
      kind: "url_credentials",
      message: `The remote MCP server URL carries ${secretParameters.length === 1 ? "a query parameter" : "query parameters"} that carry a key or token. Remove ${secretParameters.length === 1 ? "it" : "them"} from the URL before registering; REA does not store secrets in client settings. Configure authentication in the client's own settings instead.`,
    });
  return ok({ transport: "http", url: command });
};

/**
 * The exact query parameter names that carry a transport credential (API keys,
 * access tokens, signatures, passwords, OAuth codes). Only whole names match,
 * so `author`, `keyspace` or `session_region` stay part of the endpoint; see
 * the remote-registration exception in AGENTS.md. The value is never read.
 */
const SECRET_QUERY_PARAMETER =
  /^(?:api[-_]?key|x[-_]api[-_]key|key|access[-_]?token|refresh[-_]?token|id[-_]?token|auth[-_]?token|session[-_]?token|token|bearer|jwt|auth|authorization|secret|client[-_]?secret|password|passwd|pwd|sig|signature|code)$/iu;

const registrationWords = (
  text: string,
): Result<readonly string[], ClientRegistrationCommandIssue> => {
  const words: string[] = [];
  let word: string | undefined;
  let quote: "'" | '"' | undefined;
  for (const character of text) {
    if (quote !== undefined) {
      if (character === quote) quote = undefined;
      else word = `${word ?? ""}${character}`;
    } else if (character === "'" || character === '"') {
      quote = character;
      word ??= "";
    } else if (character === " ") {
      if (word !== undefined) words.push(word);
      word = undefined;
    } else word = `${word ?? ""}${character}`;
  }
  if (quote !== undefined)
    return err({
      kind: "unterminated_quote",
      message: "The registration command has an unclosed quote.",
    });
  if (word !== undefined) words.push(word);
  return ok(words);
};
