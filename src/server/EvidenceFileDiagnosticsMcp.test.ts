import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { expect, it } from "vitest";

import { analysisViewCaptureEvidence } from "../../tests/fixtures/analysisView.js";
import { createApplicationMcpHarness } from "../../tests/fixtures/applicationMcpHarness.js";
import { createTestTempDirectory } from "../../tests/fixtures/temporaryDirectory.js";
import { parseMcpToolError } from "../../tests/fixtures/mcpToolError.js";

/**
 * Issue #8453 is about the delivered MCP error, not only the reader's result. A
 * malformed Evidence file with 125,000 invalid `limitations` values keeps its
 * typed file error and path through inspect_analysis_view, with every
 * validator issue that fits the default response projected.
 */
it("delivers file validation issues up to the response through inspect_analysis_view", async () => {
  const root = await createTestTempDirectory("rea-mcp-bounded-issues-");
  const source = analysisViewCaptureEvidence();
  const { client } = await createApplicationMcpHarness();
  const inspectFile = async (name: string, document: unknown) => {
    const path = join(root, name);
    await writeFile(path, JSON.stringify(document));
    const result = await client.callTool({
      name: "inspect_analysis_view",
      arguments: {
        source: { kind: "evidence-file", path },
        view: { kind: "summary" },
      },
    });
    const { error } = parseMcpToolError(result);
    expect(error).toMatchObject({ code: "invalid_request", details: { path } });
    return error;
  };

  const many = await inspectFile("many.json", {
    ...source,
    limitations: Array.from({ length: 125_000 }, (_value, index) => index),
  });
  const issues = many.details?.content_issues;
  expect(Array.isArray(issues) ? issues.length : 0).toBeGreaterThan(10_000);
  expect(issues).toEqual(
    expect.arrayContaining([
      { path: ["limitations", 0], reason: "invalid_type", expected: "string" },
      expect.objectContaining({
        path: [],
        message: expect.stringContaining("validator issues were omitted"),
      }),
    ]),
  );

  const longKeyText = "argument".repeat(10_000);
  const longKey = await inspectFile("long-key.json", {
    ...source,
    caller_input_paths: { [longKeyText]: false },
  });
  expect(longKey.details?.content_issues).toContainEqual(
    expect.objectContaining({ path: ["caller_input_paths", longKeyText] }),
  );
});
