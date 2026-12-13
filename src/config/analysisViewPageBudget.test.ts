import { expect, it } from "vitest";
import {
  parseCliAnalysisViewPageBytes,
  parseMcpAnalysisViewPageBytes,
} from "./analysisViewPageBudget.js";
import { UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES } from "../domain/analysisView/analysisViewPageAllowance.js";

const MIB = 1024 * 1024;

it("leaves CLI pages unlimited by default", () => {
  expect(parseCliAnalysisViewPageBytes({})).toEqual({
    ok: true,
    value: UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES,
  });
});

it("sizes MCP pages from the response budget by default", () => {
  expect(parseMcpAnalysisViewPageBytes({}, 10 * MIB)).toEqual({
    ok: true,
    value: 4 * MIB,
  });
  expect(parseMcpAnalysisViewPageBytes({}, 50 * MIB)).toEqual({
    ok: true,
    value: 20 * MIB,
  });
});

it("honors a byte count or unlimited from the launch environment", () => {
  const bounded = { REA_ANALYSIS_VIEW_PAGE_BYTES: "65536" };
  expect(parseCliAnalysisViewPageBytes(bounded)).toEqual({
    ok: true,
    value: 65_536,
  });
  expect(parseMcpAnalysisViewPageBytes(bounded, 10 * MIB)).toEqual({
    ok: true,
    value: 65_536,
  });
  expect(
    parseMcpAnalysisViewPageBytes(
      { REA_ANALYSIS_VIEW_PAGE_BYTES: "unlimited" },
      10 * MIB,
    ),
  ).toEqual({ ok: true, value: UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES });
});

it("refuses a malformed override with its constraint", () => {
  for (const value of ["0", "-1", "4MiB", "", "1e6"]) {
    const parsed = parseCliAnalysisViewPageBytes({
      REA_ANALYSIS_VIEW_PAGE_BYTES: value,
    });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok)
      expect(parsed.error.message).toContain("REA_ANALYSIS_VIEW_PAGE_BYTES");
  }
});
