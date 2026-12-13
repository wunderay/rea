import { Writable } from "node:stream";
import { captureResultOutput } from "../../support/cli/capturedOutput.js";
import { expect, it } from "vitest";
import { decode } from "@toon-format/toon";
import { createCliResultOutput } from "../../../src/cli/cliResultOutput.js";
import { parseCliOutputArguments } from "../../../src/cli/cliOutput.js";
import { logCliCommand } from "../../../src/cliLogging.js";
import { silentLogger } from "../../../src/logger.js";
import { AnalysisInputError } from "../../../src/domain/analysisErrorCore.js";
import {
  formatCliOutput,
  prepareDelimitedOutput,
} from "../../../src/cli/cliOutputFormatter.js";

const writeCaptured = async (
  format: "toon" | "md",
  value: unknown,
  ...flags: string[]
) => {
  const { output, text: capturedText } = captureResultOutput([
    "--format",
    format,
    ...flags,
  ]);
  if (output === undefined) throw new Error("invalid output settings");
  expect(
    await output.write(value, { command: "fixture", duration: "1ms" }),
  ).toBe(true);
  return { output, capturedText };
};

it("writes unpaired surrogates in TOON values and keys as U+FFFD", async () => {
  for (const [value, expected] of [
    [{ name: "a\ud800b" }, { name: "a\ufffdb" }],
    [{ ["a\udc00b"]: "value" }, { ["a\ufffdb"]: "value" }],
  ] as const) {
    const { output, capturedText } = await writeCaptured("toon", value);
    expect(output.error).toBeUndefined();
    expect(decode(capturedText())).toEqual(expected);
  }
});

it.each([false, true])(
  "keeps a classified operation failure whose TOON diagnostic holds a surrogate (token window: %s)",
  async (tokenWindow) => {
    const previousExitCode = process.exitCode;
    try {
      const value = await logCliCommand(silentLogger, "fixture", async () => {
        throw new AnalysisInputError("fixture", { userMessage: "bad \ud800" });
      });
      const chunks: Buffer[] = [];
      const output = createCliResultOutput(
        parseCliOutputArguments([
          "--format",
          "toon",
          "--full-output",
          ...(tokenWindow ? ["--token-limit", "1000"] : []),
        ]),
        new Writable({
          write(chunk: Buffer, _encoding, done) {
            chunks.push(chunk);
            done();
          },
        }),
      );
      if (output === undefined) throw new Error("invalid output settings");
      expect(
        await output.write(value, {
          command: "fixture",
          duration: "1ms",
        }),
      ).toBe(true);
      const text = Buffer.concat(chunks).toString("utf8");
      expect(text).toContain("invalid_request");
      expect(text).toContain("bad \ufffd");
    } finally {
      process.exitCode = previousExitCode;
    }
  },
);

it("keeps valid supplementary characters and an authored replacement character", async () => {
  const { output, capturedText } = await writeCaptured("toon", {
    value: "😀�",
  });
  expect(output.error).toBeUndefined();
  expect(decode(capturedText())).toEqual({
    value: "😀�",
  });
});

it("only refuses malformed code units in selected TOON output", async () => {
  const { output, capturedText } = await writeCaptured(
    "toon",
    { safe: "retained", other: "\ud800" },
    "--filter-output",
    "safe",
  );
  expect(output.error).toBeUndefined();
  expect(decode(capturedText())).toBe("retained");
});

it.each([
  { flags: ["--token-limit", "1000"], selected: { value: "\ud800" } },
  { flags: ["--token-count"], selected: { ["\udc00"]: "value" } },
  { flags: ["--full-output", "--token-limit", "1000"], selected: "\ud800" },
])("writes TOON lossily for $flags", async ({ flags, selected }) => {
  const { output } = await writeCaptured("toon", selected, ...flags);
  expect(output.error).toBeUndefined();
});

it("shows NUL visibly in Markdown", () => {
  const markdown = formatCliOutput({ rows: [{ value: "a\u0000b�😀" }] }, "md");
  expect(markdown).toContain("a\\\\u0000b�😀");
  expect(markdown).not.toContain("\u0000");
});

it.each(["\ud800", "\u0000"])(
  "writes Markdown code units %j without refusing the output",
  async (value) => {
    const { output } = await writeCaptured("md", { value });
    expect(output.error).toBeUndefined();
  },
);

it("writes unpaired surrogates in delimited cells and column names", () => {
  for (const [rows, fields] of [
    [[{ x: "\ud800" }], ["x"]],
    [[{ ["\udc00"]: "x" }], ["\udc00"]],
  ] as const) {
    const result = prepareDelimitedOutput(rows, "csv", {
      fields,
      metadata: {},
    });
    expect(result.ok).toBe(true);
  }
});
