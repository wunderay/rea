import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect } from "vitest";

import { createTestTempDirectory } from "../../fixtures/temporaryDirectory.js";
import {
  cliTest,
  type CliResult,
  type TestCli,
} from "../../support/cli/cliFixture.js";

const SESSION_ID = "27d3e3f1-f1e5-49ae-91ec-95af1f343a5a";
const NON_INTEGER_TEXT = [
  "",
  " ",
  "\t",
  "1\n",
  "0x1",
  "0b1",
  "1e0",
  "+1",
  "1.0",
  "9007199254740992",
];
const NON_INTEGER_OPTION_TEXT = [...NON_INTEGER_TEXT, "-0"];

/**
 * Hex, octal, binary, exponent and integral decimal-fraction spellings that
 * the CLI reads again; the field still owns integrality and range.
 */
const EARLIER_SPELLINGS = new Set([
  "0x1",
  "0b1",
  "1e0",
  "1.0",
  "0x10",
  "0x100",
  "1e1",
  "1e2",
]);

/** A readable 256-byte file, so only option parsing can refuse the request. */
const entropySample = async (): Promise<string> => {
  const path = join(
    await createTestTempDirectory("rea-entropy-options-"),
    "sample.bin",
  );
  await writeFile(
    path,
    Uint8Array.from({ length: 256 }, (_, index) => index),
  );
  return path;
};

const expectCliValidationError = (result: CliResult, field: string): void => {
  expect(result.exitCode).toBe(1);
  expect(JSON.parse(result.stdout)).toMatchObject({
    code: "VALIDATION_ERROR",
    fieldErrors: expect.arrayContaining([
      expect.objectContaining({ path: expect.stringContaining(field) }),
    ]),
  });
};

/** The field reports no error, so the spelling was admitted. */
const expectNoFieldError = (result: CliResult, field: string): void => {
  const parsed = JSON.parse(result.stdout) as {
    fieldErrors?: readonly { path?: unknown }[];
  };
  expect(
    (parsed.fieldErrors ?? []).some(({ path }) => String(path).includes(field)),
    result.stdout,
  ).toBe(false);
};

/** Refuse spellings that stay invalid and admit the earlier spellings. */
const integerSpellings = (
  values: readonly string[],
  subject: string,
  field: string,
  run: (value: string, cli: TestCli) => Promise<CliResult>,
): void => {
  const refused = values.filter((value) => !EARLIER_SPELLINGS.has(value));
  const admitted = values.filter((value) => EARLIER_SPELLINGS.has(value));
  if (refused.length > 0)
    cliTest.for(refused)(`rejects %j as ${subject}`, async (value, { cli }) => {
      expectCliValidationError(await run(value, cli), field);
    });
  if (admitted.length > 0)
    cliTest.for(admitted)(
      `accepts the earlier spelling %j as ${subject}`,
      async (value, { cli }) => {
        expectNoFieldError(await run(value, cli), field);
      },
    );
};

describe("CLI integer arguments", () => {
  // Run independent processes before retaining the shared validation worker.
  integerSpellings(
    NON_INTEGER_OPTION_TEXT,
    "an Android method overload index",
    "overloadIndex",
    async (value, cli) =>
      cli.run({
        arguments: [
          "inspect-android-method",
          "/nonexistent/missing.apk",
          "com.example.Main",
          "run",
          `--overload-index=${value}`,
          "--json",
        ],
      }),
  );

  cliTest(
    "keeps an explicit decimal zero as an Android method overload index",
    async ({ cli }) => {
      const result = await cli.run({
        arguments: [
          "inspect-android-method",
          "/nonexistent/missing.apk",
          "com.example.Main",
          "run",
          "--overload-index=0",
          "--json",
        ],
      });

      expect(result.exitCode).toBe(1);
      expect(JSON.parse(result.stdout)).toMatchObject({
        code: "target_unavailable",
      });
    },
  );

  cliTest(
    "keeps an explicit decimal zero as an Android reference overload index",
    async ({ cli }) => {
      const result = await cli.run({
        arguments: [
          "trace-android-references",
          "/nonexistent/missing.apk",
          "com.example.Main",
          "--overload-index=0",
          "--json",
        ],
      });

      expect(result.exitCode).toBe(1);
      expect(JSON.parse(result.stdout)).toMatchObject({
        code: "target_unavailable",
      });
    },
  );

  cliTest(
    "keeps the one-based source line lower bound at the CLI boundary",
    async ({ cli }) => {
      const result = await cli.run({
        arguments: [
          "trace-web-source-location",
          "/nonexistent/manifest.json",
          "0",
          "/nonexistent/app.js.map",
          "https://example.test/app.js.map",
          "0",
          "0",
          "--json",
        ],
      });

      expectCliValidationError(result, "line");
    },
  );

  integerSpellings(
    NON_INTEGER_OPTION_TEXT,
    "an Android reference overload index",
    "overloadIndex",
    async (value, cli) => {
      return cli.run({
        arguments: [
          "trace-android-references",
          "/nonexistent/missing.apk",
          "com.example.Main",
          `--overload-index=${value}`,
          "--json",
        ],
      });
    },
  );

  integerSpellings(
    NON_INTEGER_TEXT,
    "a Cutter expected generation",
    "expectedGeneration",
    async (value, cli) => {
      return cli.run({
        arguments: ["cutter-command", SESSION_ID, value, "pdi", "--json"],
      });
    },
  );

  integerSpellings(
    NON_INTEGER_TEXT,
    "a web module script index",
    "scriptIndex",
    async (value, cli) => {
      return cli.run({
        arguments: [
          "trace-web-module-imports",
          "/nonexistent/manifest.json",
          value,
          "--json",
        ],
      });
    },
  );

  integerSpellings(
    NON_INTEGER_OPTION_TEXT,
    "an entry of a repeated web capture record selector",
    "record",
    async (value, cli) => {
      return cli.run({
        arguments: [
          "inspect-web-network-capture",
          "/nonexistent/capture.qlog",
          "qlog",
          "--record",
          "0",
          "--record",
          value,
          "--json",
        ],
      });
    },
  );
});

describe("byte-entropy window options", () => {
  // The options share one parser, so one takes every spelling. "0x10" is a
  // valid length and "0x100" a valid block size again; "384" is decimal but
  // not a power of two.
  for (const [flag, field, values] of [
    ["--offset", "offset", NON_INTEGER_OPTION_TEXT],
    ["--length", "length", ["0x10"]],
    ["--block-size", "blockSize", ["0x100", "384"]],
  ] as const) {
    integerSpellings(
      values,
      `a byte-entropy ${flag} value`,
      field,
      async (value, cli) => {
        return cli.run({
          arguments: [
            "inspect-byte-entropy",
            await entropySample(),
            `${flag}=${value}`,
            "--json",
          ],
        });
      },
    );
  }

  cliTest(
    "keeps decimal byte-entropy windows and the omitted-length default",
    async ({ cli }) => {
      const path = await entropySample();
      const window = async (...flags: string[]): Promise<unknown> => {
        const result = await cli.run({
          arguments: ["inspect-byte-entropy", path, ...flags, "--json"],
        });
        expect(result.exitCode, result.stdout).toBe(0);
        const { normalized_result: report } = JSON.parse(result.stdout) as {
          normalized_result: { block_size: number; window: unknown };
        };
        return { block_size: report.block_size, window: report.window };
      };

      expect(await window()).toEqual({
        block_size: 4096,
        window: { offset: 0, length: 256 },
      });
      expect(
        await window("--offset=016", "--length=16", "--block-size=256"),
      ).toEqual({ block_size: 256, window: { offset: 16, length: 16 } });
      expect(await window("--offset=0", "--length=0")).toEqual({
        block_size: 4096,
        window: { offset: 0, length: 0 },
      });
    },
  );
});

describe("pyc and BEAM limit options", () => {
  // One option takes every spelling. Each sibling takes one earlier spelling
  // that is read again within the field's bounds.
  for (const [command, flag, field, values] of [
    ["inspect-python-pyc", "--max-depth", "maxDepth", NON_INTEGER_OPTION_TEXT],
    ["inspect-python-pyc", "--max-file-bytes", "maxFileBytes", ["0x10"]],
    ["inspect-python-pyc", "--max-objects", "maxObjects", ["1e2"]],
    ["inspect-python-pyc", "--max-string-bytes", "maxStringBytes", ["0x1"]],
    ["inspect-deb-package", "--max-file-bytes", "maxFileBytes", ["0x10"]],
    ["inspect-deb-package", "--max-ar-members", "maxArMembers", ["1e2"]],
    ["inspect-erlang-beam", "--max-file-bytes", "maxFileBytes", ["0x10"]],
    ["inspect-erlang-beam", "--max-chunks", "maxChunks", ["1e1"]],
    ["inspect-erlang-beam", "--max-atoms", "maxAtoms", ["0b1"]],
    [
      "inspect-go-binary",
      "--max-string-literals",
      "maxStringLiterals",
      ["", "0x10", "1e2"],
    ],
  ] as const) {
    integerSpellings(
      values,
      `${command} ${flag}`,
      field,
      async (value, cli) => {
        return cli.run({
          arguments: [
            command,
            "/nonexistent/missing-artifact",
            `${flag}=${value}`,
            "--json",
          ],
        });
      },
    );
  }

  cliTest.for([
    ["inspect-python-pyc", "--max-depth=016"],
    ["inspect-deb-package", "--max-ar-members=016"],
    ["inspect-erlang-beam", "--max-chunks=016"],
  ] as const)("keeps a decimal %s limit", async ([command, flag], { cli }) => {
    const result = await cli.run({
      arguments: [command, "/nonexistent/missing-artifact", flag, "--json"],
    });

    // The limit is admitted; the missing file is refused afterwards.
    expect(result.exitCode).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      code: "invalid_request",
      details: { issues: [expect.objectContaining({ path: ["path"] })] },
    });
  });
});

describe("artifact decimal options", () => {
  // Same admission as byte-entropy windows. One option takes every spelling;
  // siblings in artifactCommands.ts take one earlier spelling each.
  for (const [command, flag, field, values] of [
    ["inspect-keyed-archive", "--offset", "offset", NON_INTEGER_OPTION_TEXT],
    ["inspect-keyed-archive", "--limit", "limit", ["", "0x10", "1e2"]],
    ["inspect-asset-catalog", "--offset", "offset", ["", "0x10"]],
    ["inspect-asset-catalog", "--limit", "limit", ["1e2"]],
    ["decode-interface-builder", "--max-documents", "maxDocuments", ["0x10"]],
    ["decode-interface-builder", "--max-objects", "maxObjects", [""]],
    [
      "decode-interface-builder",
      "--max-connections",
      "maxConnections",
      ["1e2"],
    ],
  ] as const) {
    integerSpellings(
      values,
      `${command} ${flag}`,
      field,
      async (value, cli) => {
        return cli.run({
          arguments: [
            command,
            "/nonexistent/missing-artifact",
            `${flag}=${value}`,
            "--json",
          ],
        });
      },
    );
  }

  cliTest("keeps decimal keyed-archive offset and limit", async ({ cli }) => {
    const result = await cli.run({
      arguments: [
        "inspect-keyed-archive",
        "/nonexistent/missing-archive",
        "--offset=016",
        "--limit=1",
        "--json",
      ],
    });

    expect(result.exitCode).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      code: "target_unavailable",
    });
  });
});
