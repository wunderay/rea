import { isAbsolute } from "node:path";
import { expect, it } from "vitest";

import { PRODUCT_IDENTITY } from "../../../src/identity.js";
import { systemSetupHost } from "../../../src/application/SetupHost.js";
import { createTestTempDirectory } from "../../fixtures/temporaryDirectory.js";

it.each([
  ["npm/11.16.0 node/v24.22.1", ["npx", "-y"]],
  ["bun/1.4.2", ["bunx"]],
] as const)(
  "registers setup invoked by %s through its package runner",
  async (userAgent, runnerPrefix) => {
    const home = await createTestTempDirectory("rea-runner-binding-");
    const environment = {
      HOME: home,
      USERPROFILE: home,
      PATH: process.env.PATH,
    };
    const direct = systemSetupHost(undefined, environment);
    const runner = systemSetupHost(undefined, {
      ...environment,
      npm_command: "exec",
      npm_config_user_agent: userAgent,
    });
    try {
      expect(isAbsolute(direct.registrationCommand[0]!)).toBe(true);
      const unwrapped =
        process.platform === "win32"
          ? runner.registrationCommand.slice(3)
          : runner.registrationCommand;
      expect(unwrapped).toEqual([
        ...runnerPrefix,
        PRODUCT_IDENTITY.registrationPackageSpecifier,
        "mcp",
      ]);
    } finally {
      await runner.close?.();
      await direct.close?.();
    }
  },
);
