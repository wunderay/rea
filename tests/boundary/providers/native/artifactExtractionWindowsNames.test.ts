import { lstat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { TextReader, Uint8ArrayWriter, ZipWriter } from "@zip.js/zip.js";
import { beforeEach, expect, it, vi } from "vitest";

import { parseBinaryTarget } from "../../../../src/application/BinaryTargetResolver.js";
import { artifactExtractionExecutionSchema } from "../../../../src/contracts/artifactToolContracts.js";
import { SafeOutputTree } from "../../../../src/resources/SafeOutputTree.js";
import { createTestTempDirectory } from "../../../fixtures/temporaryDirectory.js";
import { withArtifactClient } from "../../../support/artifactClientScope.js";

// The output tree applies its platform's naming rules; select Windows for the
// destination only, so its naming rules are exercised on every host.
beforeEach(() => {
  const create = SafeOutputTree.create.bind(SafeOutputTree);
  const spy = vi
    .spyOn(SafeOutputTree, "create")
    .mockImplementation((root, _platform, options) =>
      create(root, "win32", options),
    );
  return () => {
    spy.mockRestore();
  };
});

it.each([
  { member: "dir/name.", sibling: "dir/name" },
  { member: "dir/space ", sibling: "dir/space" },
  { member: "NUL", sibling: "sub/readme.txt" },
  { member: "NUL/inner.txt", sibling: "sub/readme.txt" },
])(
  "extracts the Windows name $member literally beside $sibling",
  async ({ member, sibling }) => {
    const root = await createTestTempDirectory("rea-artifact-win32-name-");
    const path = join(root, "fixture.zip");
    const writer = new ZipWriter(new Uint8ArrayWriter());
    await writer.add(sibling, new TextReader("sibling"));
    await writer.add(member, new TextReader("member"));
    await writeFile(path, await writer.close());
    const parsed = await parseBinaryTarget(path);
    if (!parsed.ok) throw parsed.error;

    const output = join(root, "output");
    const extracted = await withArtifactClient(parsed.value, (client) =>
      client.execute(
        "extract_artifact",
        artifactExtractionExecutionSchema.parse({ output_root: output }),
      ),
    );
    if (!extracted.ok) throw extracted.error;
    expect((await lstat(join(output, ...member.split("/")))).isFile()).toBe(
      true,
    );
    expect((await lstat(join(output, ...sibling.split("/")))).isFile()).toBe(
      true,
    );
  },
);

it("extracts Windows device names as ordinary files", async () => {
  const root = await createTestTempDirectory("rea-artifact-win32-device-");
  const path = join(root, "fixture.zip");
  const writer = new ZipWriter(new Uint8ArrayWriter());
  await writer.add("drivers/aux.c", new TextReader("aux"));
  await writer.add("NUL.txt", new TextReader("nul"));
  await writeFile(path, await writer.close());
  const parsed = await parseBinaryTarget(path);
  if (!parsed.ok) throw parsed.error;

  const output = join(root, "output");
  const extracted = await withArtifactClient(parsed.value, (client) =>
    client.execute(
      "extract_artifact",
      artifactExtractionExecutionSchema.parse({ output_root: output }),
    ),
  );
  if (!extracted.ok) throw extracted.error;
  expect((await lstat(join(output, "drivers", "aux.c"))).isFile()).toBe(true);
  expect((await lstat(join(output, "NUL.txt"))).isFile()).toBe(true);
});
