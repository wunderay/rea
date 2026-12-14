import { expect, it } from "vitest";
import { parseClientRegistrationConnection } from "./clientRegistrationCommand.js";

it.each([
  {
    text: '"/fixture/server path" "" --mcp',
    command: "/fixture/server path",
    args: ["", "--mcp"],
  },
  {
    text: String.raw`'C:\Program Files\server.exe' 'C:\data\file'`,
    command: String.raw`C:\Program Files\server.exe`,
    args: [String.raw`C:\data\file`],
  },
  {
    text: `fix'ture-'"server" 'a'"'"'b'`,
    command: "fixture-server",
    args: ["a'b"],
  },
  {
    text: "fixture-server '$TOKEN' ';' 'a\tb'",
    command: "fixture-server",
    args: ["$TOKEN", ";", "a\tb"],
  },
])(
  "preserves exact registration words from $text",
  ({ text, command, args }) => {
    expect(parseClientRegistrationConnection(text)).toEqual({
      ok: true,
      value: { transport: "stdio", command, args },
    });
  },
);

it.each([
  "",
  "   ",
  '""',
  "'' --mcp",
  "'unfinished",
  'server "unfinished',
  null,
  [1],
])("refuses a registration without an admitted executable (%j)", (input) =>
  expect(parseClientRegistrationConnection(input).ok).toBe(false),
);

it("preserves structured default words without command-text tokenization", () => {
  const selected = [
    String.raw`C:\fixture\server.exe`,
    "",
    "a'b",
    'x"y',
    "tab\there",
    "$TOKEN",
  ];
  const parsed = parseClientRegistrationConnection(selected);
  expect(parsed).toEqual({
    ok: true,
    value: {
      transport: "stdio",
      command: selected[0],
      args: selected.slice(1),
    },
  });
  expect(selected[1]).toBe("");
});

it("selects a remote server for a single HTTP(S) URL word, preserving its text", () => {
  for (const source of [
    "https://fixture.invalid/mcp",
    "HTTPS://fixture.invalid/mcp",
    "http://127.0.0.1:8080/mcp?team=a&mode=b",
    "'https://fixture.invalid/mcp?x=1'",
  ]) {
    const url = source.replaceAll("'", "");
    expect(parseClientRegistrationConnection(source)).toEqual({
      ok: true,
      value: { transport: "http", url },
    });
  }
  expect(
    parseClientRegistrationConnection(
      "server https://fixture.invalid/argument",
    ),
  ).toEqual({
    ok: true,
    value: {
      transport: "stdio",
      command: "server",
      args: ["https://fixture.invalid/argument"],
    },
  });
});

it("refuses URL credentials and launcher words after a URL without echoing them", () => {
  for (const source of [
    "http://fixture-user:fixture-secret@fixture.invalid/mcp",
    "https://fixture-user@fixture.invalid/mcp",
    "https://:fixture-secret@fixture.invalid/mcp",
    "https://fixture.invalid/mcp?api_key=fixture-secret",
    "https://fixture.invalid/mcp?team=a&access_token=fixture-secret",
    "https://fixture.invalid/mcp?Authorization=fixture-secret",
    "https://fixture.invalid/mcp?sig=fixture-secret",
  ]) {
    const parsed = parseClientRegistrationConnection(source);
    if (parsed.ok) throw new Error("Expected refused credentials");
    expect(parsed.error.kind).toBe("url_credentials");
    expect(parsed.error.message).not.toContain("fixture-secret");
    expect(parsed.error.message).not.toContain("fixture-user");
  }
  for (const source of [
    "https://fixture.invalid/mcp?author=fixture",
    "https://fixture.invalid/mcp?authority=fixture",
    "https://fixture.invalid/mcp?keyword=fixture",
    "https://fixture.invalid/mcp?keyspace=fixture",
    "https://fixture.invalid/mcp?session_region=fixture",
  ])
    expect(parseClientRegistrationConnection(source)).toEqual({
      ok: true,
      value: { transport: "http", url: source },
    });
  const trailing = parseClientRegistrationConnection(
    "https://fixture.invalid/mcp --flag",
  );
  expect(trailing).toMatchObject({
    ok: false,
    error: { kind: "unsupported_transport" },
  });
});

it.each([
  { input: "server\0suffix argument" },
  { input: "server 'arg\0suffix'" },
  { input: ["server\0suffix", "argument"] },
  { input: ["server", "arg\0suffix"] },
])(
  "refuses OS-unrepresentable NUL in authored command/arguments: $input",
  ({ input }) => {
    const parsed = parseClientRegistrationConnection(input);
    expect(parsed).toMatchObject({
      ok: false,
      error: { kind: "invalid_argument" },
    });
    if (parsed.ok) throw Error("Expected rejected process arguments");
    expect(parsed.error.message).toContain("NUL");
  },
);
