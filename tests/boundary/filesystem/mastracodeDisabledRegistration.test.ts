import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";

import { currentClientRegistrationCommand } from "../../../src/application/ClientRegistrationIdentity.js";
import { readClientRegistrationStatuses } from "../../../src/application/ClientRegistrationStatus.js";
import { configureClientConfiguration } from "../../../src/application/SetupClientConfiguration.js";
import { supportedClients } from "../../../src/application/SupportedClients.js";
import { createTestTempDirectory } from "../../fixtures/temporaryDirectory.js";

const MASTRACODE_COMMAND = ["/opt/rea/bin/rea", "mcp"];

const fixture = async () => {
  const home = await createTestTempDirectory("rea-mastracode-disable-");
  const configPath = join(home, ".mastracode", "mcp.json");
  await mkdir(dirname(configPath), { recursive: true });
  await writeFile(configPath, JSON.stringify({ mcpServers: {} }));
  const [client] = supportedClients(
    home,
    process.platform,
    {},
    {},
    "mastracode",
  );
  if (client === undefined) throw new Error("Mastra Code is not a client row");
  return { home, client, configPath };
};

it("keeps the saved registration aligned while MASTRACODE_DISABLE_MCP is set", async () => {
  const { home, configPath } = await fixture();
  const [command, entrypoint, ...args] = currentClientRegistrationCommand();
  if (command === undefined || entrypoint === undefined)
    throw new Error("Mastra Code needs the current launcher");
  await writeFile(
    configPath,
    JSON.stringify({
      mcpServers: { rea: { command, args: [entrypoint, ...args] } },
    }),
  );
  const status = async (value: string) =>
    (
      await readClientRegistrationStatuses(home, entrypoint, {
        platform: process.platform,
        environment: { MASTRACODE_DISABLE_MCP: value },
        selectedClientIds: ["mastracode"],
        scope: "user",
      })
    ).find(({ client }) => client === "mastracode");
  expect(await status("0")).toMatchObject({
    command_identity: "owned",
    state: "aligned",
  });
  expect(await status("1")).toMatchObject({
    command_identity: "owned",
    state: "aligned",
  });
});

it("writes the registration even while MASTRACODE_DISABLE_MCP is set", async () => {
  const { client, configPath } = await fixture();
  const disabled = await configureClientConfiguration(
    client,
    {},
    MASTRACODE_COMMAND,
    undefined,
    process.platform,
    { MASTRACODE_DISABLE_MCP: "true" },
  );
  expect(disabled.status).toBe("configured");
  expect(
    JSON.parse(await readFile(configPath, "utf8")).mcpServers.rea,
  ).toBeDefined();
});
