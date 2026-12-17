import {
  globalClient,
  registerMcpClientOnHost,
  registrationSettingsFixture,
} from "../../tests/fixtures/mcpRegistration.js";
import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ArtifactResourceScope } from "../resources/ArtifactResourceScope.js";
import { parseClientConfiguration } from "./ClientConfigurationDocument.js";
import {
  MCP_REGISTRATION_CLIENTS,
  type McpRegistrationClientId,
} from "./McpRegistrationCatalog.js";
import { supportedClientDefinition } from "./SupportedClients.js";

let resources: ArtifactResourceScope;
beforeEach(() => {
  resources = new ArtifactResourceScope();
});
afterEach(async () => {
  await resources.close();
});
const settingsFixture = registrationSettingsFixture("rea-remote-registration-");
const url = "https://fixture.invalid/mcp?team=a&mode=b";
const remote = { transport: "http", url } as const;
const launcher = { command: "/fixture/server path", args: ["", "--mcp"] };

const formatOf = (id: McpRegistrationClientId) => {
  const { format } = supportedClientDefinition(MCP_REGISTRATION_CLIENTS[id]);
  if (format === "unsupported") throw new Error(`${id} has no format`);
  return format;
};

const registeredEntry = async (
  path: string,
  format: ReturnType<typeof formatOf>,
): Promise<unknown> => {
  const parsed = parseClientConfiguration(await readFile(path, "utf8"), format);
  if (!parsed.ok) throw new Error(`${path} did not parse`);
  return parsed.value.servers.rea;
};

/** Each client's documented remote entry; see the remote profile's source. */
const NATIVE_REMOTE_ENTRIES: Record<
  Exclude<McpRegistrationClientId, "claude-desktop" | "muse-code">,
  Record<string, unknown>
> = {
  antigravity: { serverUrl: url },
  cline: { type: "streamableHttp", url },
  "cline-cli": { type: "streamableHttp", url },
  "claude-code": { type: "http", url },
  codex: { url },
  cursor: { url },
  "factory-droid": { type: "http", url },
  fx: { type: "http", url, enabled: true },
  "gemini-cli": { httpUrl: url },
  goose: {
    type: "streamable_http",
    uri: url,
    name: "rea",
    description: "",
    envs: {},
    enabled: true,
  },
  "github-copilot-cli": { type: "http", url, tools: ["*"] },
  "grok-build": { url },
  hermes: { url, enabled: true },
  junie: { url },
  "kilo-code": { type: "remote", url, enabled: true },
  "kimi-code": { url },
  "kiro-cli": { url },
  mastracode: { url },
  mcporter: { baseUrl: url },
  opencode: { type: "remote", url, enabled: true },
  pi: { url },
  vscode: { type: "http", url },
  windsurf: { serverUrl: url },
  zed: { url },
  amp: { url },
};

it.each(Object.entries(NATIVE_REMOTE_ENTRIES))(
  "writes %s's documented native remote entry, then repeats as unchanged",
  async (id, expected) => {
    const clientId = id as McpRegistrationClientId;
    const format = formatOf(clientId);
    const { path } = await settingsFixture();
    const client = globalClient(path, format, clientId);
    const first = await registerMcpClientOnHost(
      client,
      remote,
      undefined,
      resources,
    );
    expect(first.ok ? first.value : first.error).toMatchObject({
      status: "configured",
    });
    expect(await registeredEntry(path, format)).toEqual(expected);
    const repeated = await registerMcpClientOnHost(
      client,
      remote,
      undefined,
      resources,
    );
    expect(repeated.ok ? repeated.value : repeated.error).toEqual({
      status: "unchanged",
    });
  },
);

it("covers every catalog client with a remote writer or a refusal", () => {
  expect(
    Object.keys(MCP_REGISTRATION_CLIENTS)
      .filter((id) => !Object.hasOwn(NATIVE_REMOTE_ENTRIES, id))
      .sort(),
  ).toEqual(["claude-desktop", "muse-code"]);
});

it("refuses Muse Code remote registration without writing its settings", async () => {
  const original =
    '{"schema_version":1,"mcpServers":{"peer":{"command":"peer"}}}';
  const { path } = await settingsFixture(original);
  const result = await registerMcpClientOnHost(
    globalClient(path, formatOf("muse-code"), "muse-code"),
    remote,
    undefined,
    resources,
  );
  if (result.ok) throw new Error("Expected a refusal");
  expect(result.error.message).toContain("no remote MCP server entry");
  expect(await readFile(path, "utf8")).toBe(original);
});

it("fails Claude Desktop precisely without writing its settings", async () => {
  const original = '{"mcpServers":{"peer":{"command":"peer"}}}';
  const { path } = await settingsFixture(original);
  const result = await registerMcpClientOnHost(
    globalClient(path, "json", "claude-desktop"),
    remote,
    undefined,
    resources,
  );
  if (result.ok) throw new Error("Expected a refusal");
  expect(result.error.message).toContain("claude_desktop_config.json");
  expect(result.error.message).toContain("Connectors");
  expect(await readFile(path, "utf8")).toBe(original);
});

it.each([
  {
    name: "JSON (Cursor)",
    id: "cursor",
    original: `${JSON.stringify({
      mcpServers: {
        rea: {
          command: "old",
          args: ["old"],
          env: { KEEP: "1" },
          disabled: true,
          custom: { policy: "retained" },
        },
        peer: { command: "peer" },
      },
      theme: "dark",
    })}\n`,
    remoteEntry: { url, disabled: true, custom: { policy: "retained" } },
    stdioEntry: {
      command: launcher.command,
      args: launcher.args,
      disabled: true,
      custom: { policy: "retained" },
    },
    unrelated: (text: string) =>
      expect(JSON.parse(text)).toMatchObject({
        mcpServers: { peer: { command: "peer" } },
        theme: "dark",
      }),
  },
  {
    name: "TOML (Codex)",
    id: "codex",
    original: [
      "# kept comment",
      'model = "fixture"',
      "",
      "[mcp_servers.rea]",
      'command = "old"',
      'args = ["old"]',
      'env = { KEEP = "1" }',
      'cwd = "/fixture"',
      "tool_timeout_sec = 90",
      'enabled_tools = ["a"]',
      "",
      "[mcp_servers.peer]",
      'command = "peer"',
      "",
    ].join("\n"),
    remoteEntry: { url, tool_timeout_sec: 90n, enabled_tools: ["a"] },
    stdioEntry: {
      command: launcher.command,
      args: launcher.args,
      tool_timeout_sec: 90n,
      enabled_tools: ["a"],
    },
    unrelated: (text: string) => {
      expect(text).toContain("# kept comment");
      expect(text).toContain('model = "fixture"');
      expect(text).toContain("[mcp_servers.peer]");
    },
  },
  {
    name: "YAML (Goose)",
    id: "goose",
    original: [
      "GOOSE_PROVIDER: fixture",
      "extensions:",
      "  rea:",
      "    type: stdio",
      "    name: rea",
      "    cmd: old",
      "    args: [old]",
      "    enabled: true",
      "    envs: {}",
      '    description: ""',
      "    timeout: 120",
      "  peer:",
      "    type: stdio",
      "    name: peer",
      "    cmd: peer",
      "    args: []",
      "    enabled: true",
      "",
    ].join("\n"),
    remoteEntry: {
      type: "streamable_http",
      uri: url,
      name: "rea",
      enabled: true,
      envs: {},
      description: "",
      timeout: 120,
    },
    stdioEntry: {
      type: "stdio",
      cmd: launcher.command,
      args: launcher.args,
      name: "rea",
      enabled: true,
      envs: {},
      description: "",
      timeout: 120,
    },
    unrelated: (text: string) => {
      expect(text).toContain("GOOSE_PROVIDER: fixture");
      expect(text).toContain("cmd: peer");
    },
  },
] as const)(
  "switches a $name entry between stdio and remote with backups, preserving unrelated settings",
  async ({ id, original, remoteEntry, stdioEntry, unrelated }) => {
    const format = formatOf(id);
    const { path } = await settingsFixture(original);
    const client = globalClient(path, format, id);
    const toRemote = await registerMcpClientOnHost(
      client,
      remote,
      undefined,
      resources,
    );
    expect(toRemote.ok ? toRemote.value : toRemote.error).toMatchObject({
      status: "configured",
      backupPath: `${path}.rea.backup`,
    });
    expect(await readFile(`${path}.rea.backup`, "utf8")).toBe(original);
    expect(await registeredEntry(path, format)).toEqual(remoteEntry);
    unrelated(await readFile(path, "utf8"));
    const repeated = await registerMcpClientOnHost(
      client,
      remote,
      undefined,
      resources,
    );
    expect(repeated.ok ? repeated.value : repeated.error).toEqual({
      status: "unchanged",
    });
    const remoteText = await readFile(path, "utf8");
    const toStdio = await registerMcpClientOnHost(
      client,
      launcher,
      undefined,
      resources,
    );
    if (!toStdio.ok) throw toStdio.error;
    expect(toStdio.value.status).toBe("configured");
    expect(toStdio.value.backupPath).toBeDefined();
    expect(await readFile(toStdio.value.backupPath ?? "", "utf8")).toBe(
      remoteText,
    );
    expect(await registeredEntry(path, format)).toEqual(stdioEntry);
    unrelated(await readFile(path, "utf8"));
  },
);

it("refreshes an entry that selects a different remote URL", async () => {
  const { path } = await settingsFixture(
    '{"mcpServers":{"rea":{"url":"https://other.invalid/mcp"}}}',
  );
  const client = globalClient(path, "json", "cursor");
  const result = await registerMcpClientOnHost(
    client,
    remote,
    undefined,
    resources,
  );
  expect(result.ok ? result.value : result.error).toMatchObject({
    status: "configured",
  });
  expect(await registeredEntry(path, "json")).toEqual({ url });
});

it.each([
  {
    name: "a different origin",
    previous: "https://other.invalid/mcp",
    expected: { url, timeout: 30 },
  },
  {
    name: "a launcher",
    previous: undefined,
    expected: { url, timeout: 30 },
  },
  {
    name: "the same origin",
    previous: "https://fixture.invalid/old",
    expected: {
      url,
      timeout: 30,
      headers: { Authorization: "fixture-not-a-credential" },
      bearer_token_env_var: "FIXTURE_TOKEN",
    },
  },
])(
  "keeps authentication members only when replacing $name's entry with the same origin",
  async ({ previous, expected }) => {
    const { path } = await settingsFixture(
      JSON.stringify({
        mcpServers: {
          rea: {
            ...(previous === undefined
              ? { command: "old", args: [] }
              : { url: previous }),
            timeout: 30,
            headers: { Authorization: "fixture-not-a-credential" },
            bearer_token_env_var: "FIXTURE_TOKEN",
          },
        },
      }),
    );
    const result = await registerMcpClientOnHost(
      globalClient(path, "json", "cursor"),
      remote,
      undefined,
      resources,
    );
    expect(result.ok ? result.value : result.error).toMatchObject({
      status: "configured",
    });
    expect(await registeredEntry(path, "json")).toEqual(expected);
  },
);
