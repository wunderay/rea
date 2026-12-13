import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";

import { createTestTempDirectory } from "../fixtures/temporaryDirectory.js";
import { cliTest } from "../support/cli/cliFixture.js";

cliTest(
  "returns a retained route page over the former 1 MiB bound whole",
  async ({ cli }) => {
    const root = await createTestTempDirectory("rea-route-budget-recovery-");
    const source = join(root, "app.js");
    const bundle = join(root, "parent.json");
    const route = `/api/${"a".repeat(1_100_000)}`;
    await writeFile(source, `router.push(${JSON.stringify(route)});\n`);
    // The 4 MiB page allowance holds the 1.1 MB route, so the selected page
    // is delivered and its Evidence is published.
    const paged = await cli.run({
      arguments: [
        "analyze-javascript-application",
        root,
        "--detail",
        "summary",
        "--evidence_output",
        bundle,
        "--view",
        JSON.stringify({
          kind: "javascript-routes",
          collection: "routes",
          limit: 1,
        }),
        "--json",
      ],
    });
    expect(paged.exitCode, paged.stderr).toBe(0);
    expect(JSON.stringify(paged.json)).toContain(route);
    expect(await readFile(bundle, "utf8")).toContain(route);
    const request = (fields?: readonly string[]) =>
      JSON.stringify({
        source: { kind: "evidence-file", path: bundle },
        view: {
          kind: "javascript-routes",
          collection: "routes",
          limit: 1,
          ...(fields === undefined ? {} : { fields }),
        },
      });
    const wide = await cli.run({
      arguments: ["inspect-analysis-view", request(), "--json"],
    });
    expect(wide.exitCode, wide.stderr).toBe(0);
    expect(JSON.stringify(wide.json)).toContain(route);
    const narrow = await cli.run({
      arguments: [
        "inspect-analysis-view",
        request(["classification", "confidence"]),
        "--json",
      ],
    });
    expect(narrow.exitCode, narrow.stderr).toBe(0);
    expect(narrow.json).toMatchObject({
      normalized_result: {
        items: [
          expect.objectContaining({
            classification: "unknown",
            confidence: "low",
          }),
        ],
      },
    });
    expect(narrow.json).toMatchObject({
      normalized_result: {
        items: [expect.not.objectContaining({ path: expect.anything() })],
      },
    });
  },
);
