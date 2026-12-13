import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect } from "vitest";

import { createTestTempDirectory } from "../../fixtures/temporaryDirectory.js";
import { cliTest, type CliResult } from "../../support/cli/cliFixture.js";

// Hexadecimal, binary, exponent and integral-fraction spellings are accepted
// again as their integer values (16, or 10 for "1e1").
const ACCEPTED_SPELLINGS = ["0x10", "0b10000", "1e1", "16.0"];
// Signed and padded text is still refused.
const MALFORMED_TEXT = ["+16", " 16"];

const nativeUi = (...flags: string[]): string[] => [
  "observe-native-ui",
  "Demo.app",
  "--pid=16",
  "--window-id=7",
  ...flags,
];

/** A present plist, so only option parsing can refuse at validation. */
const plist = async (): Promise<string> => {
  const root = await createTestTempDirectory("rea-utility-options-");
  const path = join(root, "Info.plist");
  await writeFile(
    path,
    '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict/></plist>\n',
  );
  return path;
};

const expectFieldRefusal = (result: CliResult, field: string): void => {
  expect(result.exitCode).toBe(1);
  expect(JSON.parse(result.stdout)).toMatchObject({
    code: "VALIDATION_ERROR",
    fieldErrors: expect.arrayContaining([
      expect.objectContaining({ path: field }),
    ]),
  });
};

const expectPastValidation = (result: CliResult): void => {
  expect(JSON.parse(result.stdout)).not.toMatchObject({
    code: "VALIDATION_ERROR",
  });
};

describe("utility command integer options", () => {
  // The options share one parser, so one takes every spelling.
  cliTest.for(MALFORMED_TEXT)(
    "rejects %j as a native UI --pid value",
    async (value, { cli }) => {
      // A later flag replaces the decimal --pid default.
      const result = await cli.run({
        arguments: [...nativeUi(`--pid=${value}`), "--json"],
      });

      expectFieldRefusal(result, "pid");
    },
  );

  for (const [flag, values] of [
    ["--pid", ACCEPTED_SPELLINGS],
    ["--window-id", ["0x10"]],
    ["--max-nodes", ["0x10"]],
    ["--native-ui-deadline-ms", ["0x10"]],
  ] as const) {
    cliTest.for(values)(
      `accepts %j as a native UI ${flag} value`,
      async (value, { cli }) => {
        const result = await cli.run({
          arguments: [...nativeUi(`${flag}=${value}`), "--json"],
        });

        expectPastValidation(result);
      },
    );
  }

  cliTest('accepts "0x10" as a native command timeout', async ({ cli }) => {
    const result = await cli.run({
      arguments: [
        "inspect-plist",
        await plist(),
        "--native-command-timeout-ms=0x10",
        "--json",
      ],
    });

    expectPastValidation(result);
  });

  cliTest(
    "keeps the native deadline bounds for decimal text",
    async ({ cli }) => {
      for (const value of ["0", "2147483648"]) {
        const result = await cli.run({
          arguments: [
            ...nativeUi(`--native-ui-deadline-ms=${value}`),
            "--json",
          ],
        });
        expectFieldRefusal(result, "nativeUiDeadlineMs");
      }
      expectFieldRefusal(
        await cli.run({ arguments: [...nativeUi("--pid=0"), "--json"] }),
        "pid",
      );
    },
  );

  cliTest("admits decimal utility integer options", async ({ cli }) => {
    expectPastValidation(
      await cli.run({
        arguments: [
          ...nativeUi("--max-nodes=500", "--native-ui-deadline-ms=2147483647"),
          "--json",
        ],
      }),
    );
    expectPastValidation(
      await cli.run({
        arguments: [
          "inspect-plist",
          await plist(),
          "--native-command-timeout-ms=1000",
          "--json",
        ],
      }),
    );
  });
});
