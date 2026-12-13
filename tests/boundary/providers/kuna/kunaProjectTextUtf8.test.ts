import { expect, it } from "vitest";

import { projectAnalysisError } from "../../../../src/domain/analysisErrorProjection.js";
import { run, session } from "./kunaSessionFixture.js";

it.skipIf(process.platform === "win32").each([
  { bytes: [0xff], valid: false },
  { bytes: [...Buffer.from("�Δ")], valid: true },
])(
  "keeps cached function text faithful to its source bytes ($valid)",
  async ({ bytes, valid }) => {
    const { open } = await session("rea-kuna-project-text-", {
      cBodyComment: bytes,
    });
    const client = open();

    // Assembly requires the published project. The next query therefore reads
    // the verified on-disk .c span instead of a cold subprocess response.
    const assembly = await run(client, "procedure_assembly", {
      procedure: "main",
    });
    expect(assembly.rawResult).toMatchObject({
      source: { kind: "project-export" },
    });
    const result = await client.execute("procedure_pseudo_code", {
      procedure: "main",
    });
    if (valid) {
      expect(result).toMatchObject({
        ok: true,
        value: {
          result: expect.stringContaining("/*�Δ*/"),
          rawResult: { source: { kind: "project-export" } },
        },
      });
    } else {
      // Invalid bytes decode lossily instead of refusing the cached span.
      expect(result).toMatchObject({
        ok: true,
        value: {
          result: expect.stringContaining("/*\uFFFD*/"),
          rawResult: { source: { kind: "project-export" } },
        },
      });
    }
    // Lossy C body text does not change independently verified assembly.
    const again = await run(client, "procedure_assembly", {
      procedure: "main",
    });
    expect(again.result).toEqual(assembly.result);
  },
);
