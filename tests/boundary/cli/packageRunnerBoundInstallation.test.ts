import { mkdir, readFile, rm, symlink } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { expect } from "vitest";
import { z } from "zod";
import { npmInvocation } from "../../../scripts/lib/npm-invocation.mjs";
import { PRODUCT_IDENTITY } from "../../../src/identity.js";
import { createTestTempDirectory } from "../../fixtures/temporaryDirectory.js";
import { cliTest } from "../../support/cli/cliFixture.js";
import type { TestProcesses } from "../../support/process/processFixture.js";

const registrationSchema = z.object({
  mcpServers: z.object({
    rea: z.object({ command: z.string(), args: z.array(z.string()) }),
  }),
});

const offlineNpmEnvironment = (root: string, home: string) => ({
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  npm_config_cache: join(root, "cache"),
  npm_config_prefix: join(root, "prefix"),
  npm_config_userconfig: join(root, "user.npmrc"),
  npm_config_globalconfig: join(root, "global.npmrc"),
  npm_config_update_notifier: "false",
});

const runOfflineSetup = async (
  processes: TestProcesses,
  cwd: string,
  environment: NodeJS.ProcessEnv,
) => {
  const npm = npmInvocation(
    [
      "exec",
      "--offline",
      "--ignore-scripts",
      "--yes",
      `--package=file:${resolve(".")}`,
      "--",
      "rea",
      "setup",
      "--client",
      "omp",
      "--no-skill",
      "--yes",
      "--json",
    ],
    environment,
  );
  const setup = await processes.run(npm.command, npm.arguments, {
    cwd,
    env: environment,
  });
  expect(setup.exitCode, setup.stderr).toBe(0);
};

cliTest.skipIf(process.platform === "win32")(
  "real npx setup keeps writing a pinned npx registration",
  async ({ cli, processes }) => {
    const root = await createTestTempDirectory("rea-real-npx-setup-");
    const home = join(root, "home"),
      trusted = join(root, "trusted"),
      cache = join(root, "cache");
    for (const path of [home, trusted]) await mkdir(path, { recursive: true });
    const environment = offlineNpmEnvironment(root, home);
    const configPath = join(home, ".omp", "agent", "mcp.json");
    const npxSetup = async () => {
      await runOfflineSetup(processes, trusted, environment);
      return readFile(configPath, "utf8");
    };

    const original = await npxSetup();
    expect(
      registrationSchema.parse(JSON.parse(original)).mcpServers.rea,
    ).toEqual({
      command: "npx",
      args: ["-y", PRODUCT_IDENTITY.registrationPackageSpecifier, "mcp"],
    });
    await rm(join(cache, "_npx"), { recursive: true, force: true });
    const doctor = await cli.run({
      arguments: ["doctor", "--client", "omp", "--skill=false", "--json"],
      cwd: trusted,
      environment: { HOME: home, USERPROFILE: home },
    });
    expect(doctor.json).toMatchObject({
      identity: {
        registrations: expect.arrayContaining([
          expect.objectContaining({
            client: "omp",
            command_identity: "owned",
            state: "aligned",
          }),
        ]),
      },
    });
    expect(await npxSetup()).toBe(original);
  },
);

cliTest.skipIf(process.platform === "win32")(
  "mcp add preserves a selected entrypoint with spaces and both quote characters",
  async ({ processes }) => {
    const home = await createTestTempDirectory("rea-amp-command-");
    const bin = join(home, `bin 'quoted' "double"`);
    await mkdir(bin);
    const alias = join(bin, "rea");
    await symlink(resolve("scripts/rea.mjs"), alias);
    const result = await processes.run(
      process.execPath,
      [alias, "mcp", "add", "--agent", "amp"],
      {
        cwd: home,
        env: {
          ...process.env,
          HOME: home,
          USERPROFILE: home,
          PATH: [bin, process.env.PATH ?? ""].join(delimiter),
        },
      },
    );
    expect(result.exitCode, result.stderr).toBe(0);
    const settings = z
      .object({
        "amp.mcpServers": z.object({
          rea: z.object({ command: z.string(), args: z.array(z.string()) }),
        }),
      })
      .parse(
        JSON.parse(
          await readFile(join(home, ".config", "amp", "settings.json"), "utf8"),
        ),
      );
    expect(settings["amp.mcpServers"].rea.args).toEqual([alias, "mcp"]);
    const start = await processes.run(
      settings["amp.mcpServers"].rea.command,
      [alias, "--version"],
      { cwd: home },
    );
    expect(start.exitCode, start.stderr).toBe(0);
    expect(start.stdout).toContain(PRODUCT_IDENTITY.packageVersion);
  },
);
