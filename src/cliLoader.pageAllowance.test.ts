import { afterEach, expect, it, vi } from "vitest";

import { parseCliGlobalArguments } from "./cliBuiltinArguments.js";
import * as allowance from "./domain/analysisView/analysisViewPageAllowance.js";
import { loadCliRuntime } from "./cliLoader.js";

// A built package records each top-level command's registrar, so a one-shot
// command builds only its own shell instead of the complete CLI.
vi.mock("./recordedCliCommandRegistrations.js", () => ({
  RECORDED_CLI_COMMAND_REGISTRATIONS: { setup: "setup" },
}));

afterEach(() => {
  allowance.selectAnalysisViewPageBytes(
    allowance.DEFAULT_ANALYSIS_VIEW_PAGE_BYTES,
  );
});

const buildRecordedCli = async (environment: NodeJS.ProcessEnv) => {
  const runtime = await loadCliRuntime(
    parseCliGlobalArguments(["setup"]),
    environment,
    undefined,
  );
  try {
    runtime.createCli(undefined);
  } finally {
    await runtime.closeCliResources();
  }
};

it("gives a recorded one-shot command the unlimited CLI page allowance", async () => {
  allowance.selectAnalysisViewPageBytes(
    allowance.DEFAULT_ANALYSIS_VIEW_PAGE_BYTES,
  );
  await buildRecordedCli({});
  expect(allowance.ANALYSIS_VIEW_PAGE_BYTES).toBe(
    allowance.UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES,
  );
});

it("applies the page-size override to a recorded one-shot command", async () => {
  await buildRecordedCli({ REA_ANALYSIS_VIEW_PAGE_BYTES: "65536" });
  expect(allowance.ANALYSIS_VIEW_PAGE_BYTES).toBe(65_536);
});
