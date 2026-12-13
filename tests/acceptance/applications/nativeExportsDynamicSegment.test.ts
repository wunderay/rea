import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import { elfExportImage } from "../../fixtures/binaryDiagnostics/nativeExports.js";
import { connectLocalToolsMcp } from "../../fixtures/localToolsMcp.js";
import { createTestTempDirectory } from "../../fixtures/temporaryDirectory.js";
import { cliTest } from "../../support/cli/cliFixture.js";
import { readNativeExports } from "../../support/cli/nativeExports.js";

cliTest.for(["CLI", "stdio MCP"] as const)(
  "keeps unenumerated ELF dynamic exports unsupported through %s",
  async (surface, { cli }) => {
    const root = await createTestTempDirectory("rea-elf-dynamic-exports-");
    const mcp =
      surface === "stdio MCP" ? await connectLocalToolsMcp() : undefined;
    for (const encoding of [
      { bits: 64, little: true },
      { bits: 32, little: false },
    ] as const) {
      for (const sectionHeaders of ["null-only", false, true] as const) {
        const path = join(
          root,
          `exports-${encoding.bits}-${sectionHeaders}.so`,
        );
        const bytes = elfExportImage({
          ...encoding,
          symbols: [{ name: "exported_answer" }],
          dynamicSegment: true,
          sectionHeaders,
        });
        await writeFile(path, bytes);
        const result = await readNativeExports(mcp ?? cli, path);
        expect(result).toMatchObject({
          format: "elf",
          coverage: {
            status: sectionHeaders === true ? "complete" : "unsupported",
            exports: sectionHeaders === true ? 1 : 0,
          },
          issues: [],
        });
        if (sectionHeaders === true) {
          expect(result.exports).toMatchObject([{ name: "exported_answer" }]);
        } else {
          expect(result.exports).toEqual([]);
          expect(result.coverage.reason).toContain("dynamic segment");
          expect(result.limitations.join(" ")).not.toContain(
            "so it exports no dynamic symbols",
          );
        }
      }
    }
  },
);

cliTest.for(["CLI", "stdio MCP"] as const)(
  "keeps exports beside a non-null reserved ELF symbol through %s",
  async (surface, { cli }) => {
    const root = await createTestTempDirectory("rea-elf-null-symbol-");
    const mcp =
      surface === "stdio MCP" ? await connectLocalToolsMcp() : undefined;
    for (const encoding of [
      { bits: 64, little: true },
      { bits: 32, little: false },
    ] as const) {
      const path = join(root, `exports-${encoding.bits}.so`);
      const bytes = elfExportImage({
        ...encoding,
        symbols: [{ name: "kept_export" }],
      });
      // The authored fixture's dynamic symbol table starts at file offset 0x100.
      // Byte 4 is st_info for ELF64 and part of st_value for ELF32, never st_name.
      bytes[0x104] = 1;
      await writeFile(path, bytes);
      const result = await readNativeExports(mcp ?? cli, path);
      expect(result.exports.map(({ name }) => name)).toEqual(["kept_export"]);
      // The reserved entry is skipped and its nonzero fields are noted.
      expect(result.limitations).toContainEqual(
        expect.stringMatching(/symbol 0\b.*0x100\b.*nonzero fields/su),
      );
      expect(Buffer.compare(await readFile(path), bytes)).toBe(0);
    }
  },
);

cliTest.for(["CLI", "stdio MCP"] as const)(
  "keeps exports when the ELF null symbol's st_name is nonzero through %s",
  async (surface, { cli }) => {
    const root = await createTestTempDirectory("rea-elf-null-st-name-");
    const mcp =
      surface === "stdio MCP" ? await connectLocalToolsMcp() : undefined;
    for (const encoding of [
      { bits: 64, little: true },
      { bits: 32, little: false },
    ] as const) {
      const path = join(root, `exports-${encoding.bits}.so`);
      const bytes = elfExportImage({
        ...encoding,
        symbols: [{ name: "kept_export" }],
      });
      // The fixture's dynamic symbol table starts at file offset 0x100.
      if (encoding.little) bytes.writeUInt32LE(0x956, 0x100);
      else bytes.writeUInt32BE(0x956, 0x100);
      await writeFile(path, bytes);
      const result = await readNativeExports(mcp ?? cli, path);
      expect(result.exports.map(({ name }) => name)).toEqual(["kept_export"]);
      expect(result).toMatchObject({
        issues: [],
        coverage: { status: "complete", examined_entries: 1, exports: 1 },
      });
      // The skipped null entry is noted by its index, offset and st_name.
      expect(result.limitations).toContainEqual(
        expect.stringMatching(/symbol 0\b.*0x100\b.*0x956\b/su),
      );
      expect(Buffer.compare(await readFile(path), bytes)).toBe(0);
    }
  },
);
