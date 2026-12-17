import { expectResultValue } from "../../tests/support/expectResultValue.js";
import { registerMcpClientOnHost } from "../../tests/fixtures/mcpRegistration.js";
import { HOST_PLATFORM } from "../platform/HostPlatform.js";
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createTestTempDirectory } from "../../tests/fixtures/temporaryDirectory.js";
import { projectAnalysisError } from "../domain/analysisErrorProjection.js";
import { ArtifactResourceScope } from "../resources/ArtifactResourceScope.js";
import {
  effectiveClientServer,
  parseClientConfiguration,
} from "./ClientConfigurationDocument.js";
import { ClientConfigurationPublication } from "./ClientConfigurationPublication.js";
import { mergeClientConfigurationDocuments } from "./ClientConfigurationFiles.js";
import {
  prepareRegistration,
  verifyEffectiveRegistration,
} from "./McpRegistrationConfiguration.js";
import {
  mcpClientRegistrationProfile,
  resolveMcpRegistrationClients,
  type McpRegistrationClient,
} from "./McpRegistrationCatalog.js";

let resources: ArtifactResourceScope;
beforeEach(() => {
  resources = new ArtifactResourceScope();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await resources.close();
});
const launcher = { command: "/fixture/server path", args: ["", "--mcp"] };
const write = async (path: string, value: unknown): Promise<string> => {
  await mkdir(dirname(path), { recursive: true });
  const text = `${JSON.stringify(value)}\n`;
  await writeFile(path, text);
  return text;
};
const clientFor = (
  configPath: string,
  configPaths: readonly string[],
  format: "kilo" | "opencode" = "kilo",
): Extract<McpRegistrationClient, { scope: "project" }> => ({
  id: format === "kilo" ? "kilo-code" : "opencode",
  registrationProfile: mcpClientRegistrationProfile(
    format === "kilo" ? "kilo-code" : "opencode",
  ),
  displayName: format === "kilo" ? "Kilo Code" : "OpenCode",
  configPath,
  configPaths,
  format,
  scope: "project",
  projectRoot: dirname(configPath),
  readOnlyConfigPaths: [],
});
const effective = (
  texts: readonly string[],
  format: "kilo" | "opencode" = "kilo",
) => {
  const parsed = mergeClientConfigurationDocuments(
    texts.map((text) =>
      expectResultValue(parseClientConfiguration(text, format)),
    ),
    HOST_PLATFORM.platform,
  );
  if (parsed === undefined)
    throw new Error("Fixture has no configuration documents");
  return effectiveClientServer(parsed, "rea");
};

it("retains lower Kilo disable/environment policy without copying its source into the write target", async () => {
  const root = await createTestTempDirectory("rea-registration-layer-");
  const missing = join(root, "absent", "config.json");
  const lower = join(root, "lower", "kilo.json");
  const target = join(root, "project", "kilo.json");
  const lowerText = await write(lower, {
    mcp: {
      rea: {
        type: "local",
        command: ["old"],
        enabled: false,
        environment: { LOWER: "1" },
        custom: { source: "lower" },
      },
    },
  });
  const targetDocument = {
    theme: "target",
    mcp: { peer: { type: "local", command: ["peer"] } },
  };
  const originalTarget = await write(target, targetDocument);
  const client = clientFor(target, [missing, lower, target]);
  expect(
    await registerMcpClientOnHost(client, launcher, undefined, resources),
  ).toMatchObject({ ok: true });
  const targetText = await readFile(target, "utf8");
  expect(JSON.parse(targetText)).toEqual({
    ...targetDocument,
    mcp: {
      ...targetDocument.mcp,
      rea: { type: "local", command: [launcher.command, ...launcher.args] },
    },
  });
  expect(effective([lowerText, targetText])).toMatchObject({
    command: [launcher.command, ...launcher.args],
    enabled: false,
    environment: { LOWER: "1" },
    custom: { source: "lower" },
  });
  expect(await readFile(lower, "utf8")).toBe(lowerText);
  expect(await readFile(`${target}.rea.backup`, "utf8")).toBe(originalTarget);
  await expect(readFile(`${lower}.rea.backup`, "utf8")).rejects.toMatchObject({
    code: "ENOENT",
  });
});

it("refuses a higher Kilo file launcher before creating the lower selected target", async () => {
  const root = await createTestTempDirectory(
    "rea-registration-layer-conflict-",
  );
  const target = join(root, "project", "kilo.json");
  const higher = join(root, "outside-project", "kilo.json");
  const higherText = await write(higher, {
    mcp: {
      rea: { type: "local", command: ["higher-server", "higher-argument"] },
    },
  });
  const result = await registerMcpClientOnHost(
    {
      ...clientFor(target, [
        join(root, "absent", "config.json"),
        target,
        higher,
      ]),
      projectRoot: root,
    },
    launcher,
    undefined,
    resources,
  );
  expect(result).toMatchObject({
    ok: false,
    error: {
      _tag: "ConfigurationError",
      message: expect.stringContaining("overrides the selected stdio launcher"),
    },
  });
  await expect(lstat(target)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(lstat(dirname(target))).rejects.toMatchObject({
    code: "ENOENT",
  });
  expect(await readFile(higher, "utf8")).toBe(higherText);
  await expect(readFile(`${higher}.rea.backup`, "utf8")).rejects.toMatchObject({
    code: "ENOENT",
  });
});

it.each(["kilo", "opencode"] as const)(
  "reports the retained backup when a higher %s layer invalidates publication",
  async (format) => {
    const root = await createTestTempDirectory(
      "rea-registration-layer-readback-",
    );
    const project = join(root, "project");
    const target = join(
      project,
      format === "kilo" ? "kilo.json" : "opencode.jsonc",
    );
    const higher =
      format === "kilo"
        ? join(root, "higher", "kilo.json")
        : join(project, ".opencode", "opencode.json");
    const original = await write(target, {
      theme: "target",
      ...(format === "opencode" ? { mcp: { servers: {} } } : {}),
    });
    const higherRow = { type: "local", command: ["higher-server"] };
    const higherDocument = {
      mcp:
        format === "kilo"
          ? { rea: higherRow }
          : { servers: { rea: higherRow } },
    };
    let client: McpRegistrationClient;
    if (format === "kilo") client = clientFor(target, [target, higher]);
    else {
      const selected = await resolveMcpRegistrationClients(
        {
          agents: ["opencode"],
          global: false,
          home: join(root, "home"),
          cwd: project,
          platform: HOST_PLATFORM.platform,
          environment: {},
        },
        resources,
      );
      if (!selected.ok) throw selected.error;
      const [projectClient] = selected.value;
      if (projectClient === undefined)
        throw new Error("OpenCode project was not selected");
      client = projectClient;
    }
    const publish = ClientConfigurationPublication.write;
    let higherText: string | undefined;
    vi.spyOn(ClientConfigurationPublication, "write").mockImplementation(
      async (...args) => {
        const publication = await publish(...args);
        higherText = await write(higher, higherDocument);
        return publication;
      },
    );
    const result = await registerMcpClientOnHost(
      client,
      launcher,
      undefined,
      resources,
    );
    if (result.ok)
      throw new Error("Registration should refuse the changed launcher");
    const backup = `${target}.rea.backup`;
    expect(result.error.message).toContain(
      "overrides the selected stdio launcher",
    );
    expect(
      projectAnalysisError(result.error).details?.diagnostics,
    ).toMatchObject({
      settings_path: target,
      backup_path: backup,
      ...(format === "opencode" ? { override_path: higher } : {}),
    });
    expect(await readFile(target, "utf8")).toBe(original);
    expect(await readFile(backup, "utf8")).toBe(original);
    expect(await readFile(higher, "utf8")).toBe(higherText);
  },
);

it("refuses a conflicting KILO_CONFIG_CONTENT launcher without mutating the inline source or creating a target", async () => {
  const root = await createTestTempDirectory(
    "rea-registration-inline-conflict-",
  );
  const target = join(root, "project", "kilo.json");
  const inline = {
    origin: "KILO_CONFIG_CONTENT",
    documents: [
      expectResultValue(
        parseClientConfiguration(
          '{"mcp":{"rea":{"type":"local","command":["inline-server"]}}}',
          "kilo",
        ),
      ),
    ],
  } as const;
  const beforeInline = structuredClone(inline);
  const result = await registerMcpClientOnHost(
    {
      ...clientFor(target, [target]),
      projectRoot: root,
      inlineConfiguration: inline,
    },
    launcher,
    undefined,
    resources,
  );
  expect(result).toMatchObject({
    ok: false,
    error: {
      _tag: "ConfigurationError",
      diagnostics: { inline_origin: "KILO_CONFIG_CONTENT" },
    },
  });
  await expect(lstat(target)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(lstat(dirname(target))).rejects.toMatchObject({
    code: "ENOENT",
  });
  expect(inline).toEqual(beforeInline);
});

it("retains harmless higher file and inline metadata as read-only inherited facts", async () => {
  const root = await createTestTempDirectory(
    "rea-registration-higher-metadata-",
  );
  const target = join(root, "project", "kilo.json");
  const higher = join(root, "outside-project", "kilo.json");
  const own = {
    type: "local",
    command: ["old"],
    enabled: true,
    environment: { OWN: "1" },
    custom: { own: true },
  };
  const targetDocument = {
    theme: "target",
    mcp: { rea: own, peer: { command: ["peer"] } },
  };
  await write(target, targetDocument);
  const higherText = await write(higher, {
    mcp: {
      rea: {
        enabled: false,
        environment: { HIGHER: "1" },
        custom: { higher: true },
      },
    },
  });
  const inlineText =
    '{"mcp":{"rea":{"environment":{"INLINE":"1"},"custom":{"inline":true}}}}';
  const inline = {
    origin: "KILO_CONFIG_CONTENT",
    documents: [
      expectResultValue(parseClientConfiguration(inlineText, "kilo")),
    ],
  } as const;
  const beforeInline = structuredClone(inline);
  const client = {
    ...clientFor(target, [target, higher]),
    inlineConfiguration: inline,
  };
  expect(
    await registerMcpClientOnHost(client, launcher, undefined, resources),
  ).toMatchObject({ ok: true });
  const targetText = await readFile(target, "utf8");
  expect(JSON.parse(targetText)).toEqual({
    ...targetDocument,
    mcp: {
      ...targetDocument.mcp,
      rea: { ...own, command: [launcher.command, ...launcher.args] },
    },
  });
  expect(effective([targetText, higherText, inlineText])).toMatchObject({
    command: [launcher.command, ...launcher.args],
    enabled: false,
    environment: { OWN: "1", HIGHER: "1", INLINE: "1" },
    custom: { own: true, higher: true, inline: true },
  });
  expect(await readFile(higher, "utf8")).toBe(higherText);
  expect(inline).toEqual(beforeInline);
});

it("writes a complete OpenCode V2 row while leaving the lower policy file intact", async () => {
  const root = await createTestTempDirectory(
    "rea-registration-native-dialect-",
  );
  const lower = join(root, "lower", "opencode.json");
  const target = join(root, "project", "opencode.json");
  const lowerText = await write(lower, {
    mcp: {
      servers: {
        rea: {
          type: "local",
          command: ["old"],
          disabled: true,
          environment: { LOWER: "1" },
        },
      },
    },
  });
  const peer = { type: "local", command: ["peer"] };
  await write(target, { mcp: { peer } });
  expect(
    await registerMcpClientOnHost(
      clientFor(target, [lower, target], "opencode"),
      launcher,
      undefined,
      resources,
    ),
  ).toMatchObject({ ok: true });
  const targetText = await readFile(target, "utf8");
  expect(JSON.parse(targetText)).toEqual({
    mcp: {
      peer,
      servers: {
        rea: {
          type: "local",
          command: [launcher.command, ...launcher.args],
          disabled: false,
        },
      },
    },
  });
  expect(effective([lowerText, targetText], "opencode")).toEqual({
    type: "local",
    command: [launcher.command, ...launcher.args],
    disabled: false,
  });
  expect(await readFile(lower, "utf8")).toBe(lowerText);
});

it("publishes through the last repeated target layer without copying intervening read-only policy", async () => {
  const root = await createTestTempDirectory(
    "rea-registration-repeated-layer-",
  );
  const target = join(root, "selected", "kilo.json");
  const middle = join(root, "middle", "kilo.json");
  const targetDocument = {
    theme: "target",
    mcp: { peer: { command: ["peer"] } },
  };
  const originalTarget = await write(target, targetDocument);
  const middleText = await write(middle, {
    mcp: {
      rea: {
        type: "local",
        command: ["middle-old"],
        enabled: false,
        environment: { MIDDLE: "1" },
        custom: { readOnly: true },
      },
    },
  });
  const result = await registerMcpClientOnHost(
    clientFor(target, [target, middle, target]),
    launcher,
    undefined,
    resources,
  );
  expect(result).toMatchObject({ ok: true, value: { status: "configured" } });
  const targetText = await readFile(target, "utf8");
  expect(JSON.parse(targetText)).toEqual({
    ...targetDocument,
    mcp: {
      ...targetDocument.mcp,
      rea: { type: "local", command: [launcher.command, ...launcher.args] },
    },
  });
  expect(effective([targetText, middleText, targetText])).toMatchObject({
    command: [launcher.command, ...launcher.args],
    enabled: false,
    environment: { MIDDLE: "1" },
    custom: { readOnly: true },
  });
  expect(await readFile(middle, "utf8")).toBe(middleText);
  expect(await readFile(`${target}.rea.backup`, "utf8")).toBe(originalTarget);
  await expect(readFile(`${middle}.rea.backup`, "utf8")).rejects.toMatchObject({
    code: "ENOENT",
  });
});

it.each([
  {
    name: "a different origin",
    lowerUrl: "https://other.invalid/mcp",
    refused: true,
  },
  {
    name: "the same origin",
    lowerUrl: "https://fixture.invalid/old",
    refused: false,
  },
])(
  "pairs lower Kilo authentication with a remote URL only on $name",
  async ({ lowerUrl, refused }) => {
    const root = await createTestTempDirectory("rea-registration-layer-auth-");
    const lower = join(root, "lower", "kilo.json");
    const target = join(root, "project", "kilo.json");
    const lowerText = await write(lower, {
      mcp: {
        rea: {
          type: "remote",
          url: lowerUrl,
          headers: { Authorization: "fixture-not-a-credential" },
        },
      },
    });
    const originalTarget = await write(target, { theme: "target" });
    const url = "https://fixture.invalid/mcp";
    const result = await registerMcpClientOnHost(
      clientFor(target, [lower, target]),
      { transport: "http", url },
      undefined,
      resources,
    );
    if (refused) {
      if (result.ok)
        throw new Error("Expected the inherited headers to be refused");
      expect(result.error.message).toContain("headers");
      expect(result.error.message).not.toContain("fixture-not-a-credential");
      expect(await readFile(target, "utf8")).toBe(originalTarget);
      return;
    }
    expect(result).toMatchObject({ ok: true });
    expect(
      effective([lowerText, await readFile(target, "utf8")]),
    ).toMatchObject({
      url,
      headers: { Authorization: "fixture-not-a-credential" },
    });
  },
);

it.each([
  {
    name: "a newer lower layer's same-origin URL beside older headers for another origin",
    oldest: {
      type: "remote",
      url: "https://other.invalid/mcp",
      headers: { Authorization: "fixture-other" },
    },
    newer: { type: "remote", url: "https://fixture.invalid/old" },
    refused: true,
  },
  {
    name: "a same-origin value that overrides another origin's older value",
    oldest: {
      type: "remote",
      url: "https://other.invalid/mcp",
      headers: { Authorization: "fixture-other" },
    },
    newer: {
      type: "remote",
      url: "https://fixture.invalid/old",
      headers: { Authorization: "fixture-same" },
    },
    refused: true,
  },
  {
    name: "headers in a layer without its own URL",
    oldest: { type: "remote", url: "https://fixture.invalid/old" },
    newer: { headers: { Authorization: "fixture-same" } },
    refused: true,
  },
  {
    name: "two same-origin layers",
    oldest: {
      type: "remote",
      url: "https://fixture.invalid/one",
      headers: { "X-Fixture": "fixture-one" },
    },
    newer: {
      type: "remote",
      url: "https://fixture.invalid/two",
      headers: { Authorization: "fixture-same" },
    },
    refused: false,
  },
])(
  "attributes Kilo authentication per layer across three layers: $name",
  async ({ oldest, newer, refused }) => {
    const root = await createTestTempDirectory("rea-registration-layer-auth3-");
    const first = join(root, "first", "kilo.json");
    const second = join(root, "second", "kilo.json");
    const target = join(root, "project", "kilo.json");
    const firstText = await write(first, { mcp: { rea: oldest } });
    const secondText = await write(second, { mcp: { rea: newer } });
    const originalTarget = await write(target, { theme: "target" });
    const url = "https://fixture.invalid/mcp";
    const result = await registerMcpClientOnHost(
      clientFor(target, [first, second, target]),
      { transport: "http", url },
      undefined,
      resources,
    );
    if (refused) {
      if (result.ok)
        throw new Error("Expected foreign authentication to be refused");
      expect(result.error.message).toContain("headers");
      expect(result.error.message).not.toContain("fixture-");
      expect(await readFile(target, "utf8")).toBe(originalTarget);
      return;
    }
    expect(result).toMatchObject({ ok: true });
    expect(
      effective([firstText, secondText, await readFile(target, "utf8")]),
    ).toMatchObject({
      url,
      headers: { "X-Fixture": "fixture-one", Authorization: "fixture-same" },
    });
  },
);

it("re-checks layer authentication when another layer changes after preparation", async () => {
  const root = await createTestTempDirectory("rea-registration-layer-race-");
  const lower = join(root, "lower", "kilo.json");
  const target = join(root, "project", "kilo.json");
  await write(lower, { theme: "lower" });
  await write(target, { theme: "target" });
  const client = clientFor(target, [lower, target]);
  const url = "https://fixture.invalid/mcp";
  const prepared = expectResultValue(
    await prepareRegistration(
      target,
      client,
      { transport: "http", url },
      HOST_PLATFORM.platform,
    ),
  );
  expect(
    await verifyEffectiveRegistration(prepared, prepared.contents),
  ).toMatchObject({ ok: true });

  await write(lower, {
    mcp: {
      rea: {
        type: "remote",
        url: "https://other.invalid/mcp",
        headers: { Authorization: "fixture-not-a-credential" },
      },
    },
  });
  const verified = await verifyEffectiveRegistration(
    prepared,
    prepared.contents,
  );
  expect(verified).toMatchObject({
    ok: false,
    error: { message: expect.stringContaining("headers") },
  });
  expect(JSON.stringify(verified)).not.toContain("fixture-not-a-credential");
});
