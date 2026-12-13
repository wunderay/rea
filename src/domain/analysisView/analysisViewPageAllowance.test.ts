import { afterEach, expect, it } from "vitest";
import { createRowByteBudget } from "./analysisViewPageBudget.js";
import {
  ANALYSIS_VIEW_PAGE_ALLOWANCE,
  ANALYSIS_VIEW_PAGE_BYTES,
  DEFAULT_ANALYSIS_VIEW_PAGE_BYTES,
  UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES,
  analysisViewPageBytesForResponseBudget,
  selectAnalysisViewPageBytes,
  selectAnalysisViewPageBytesForTesting,
} from "./analysisViewPageAllowance.js";

afterEach(() => {
  selectAnalysisViewPageBytesForTesting();
  selectAnalysisViewPageBytes(DEFAULT_ANALYSIS_VIEW_PAGE_BYTES);
});

it("defaults to the page that fits the default 10 MiB MCP response", () => {
  expect(ANALYSIS_VIEW_PAGE_BYTES).toBe(4 * 1024 * 1024);
  expect(analysisViewPageBytesForResponseBudget(10 * 1024 * 1024)).toBe(
    4 * 1024 * 1024,
  );
});

it("raises the page with the MCP response budget", () => {
  expect(analysisViewPageBytesForResponseBudget(100 * 1024 * 1024)).toBe(
    40 * 1024 * 1024,
  );
  const unlimited = analysisViewPageBytesForResponseBudget(
    Number.MAX_SAFE_INTEGER,
  );
  expect(Number.isSafeInteger(unlimited)).toBe(true);
  expect(unlimited).toBeGreaterThan(2 ** 50);
});

it("admits several megabytes of rows into one default page", () => {
  const budget = createRowByteBudget({ rows: [] }, "reject");
  const row = "x".repeat(512 * 1024);
  const admitted = Array.from({ length: 6 }, () => budget.admit(row));
  expect(budget.envelopeFits).toBe(true);
  expect(admitted).toEqual(Array.from({ length: 6 }, () => true));
  expect(budget.canAdmitMore()).toBe(true);
});

it("keeps every row on one page when the allowance is unlimited", () => {
  selectAnalysisViewPageBytes(UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES);
  expect(ANALYSIS_VIEW_PAGE_ALLOWANCE).toBe(
    "The unlimited analysis-view page allowance",
  );
  const budget = createRowByteBudget({ rows: [] }, "reject");
  const row = "x".repeat(1024 * 1024);
  expect(Array.from({ length: 12 }, () => budget.admit(row))).toEqual(
    Array.from({ length: 12 }, () => true),
  );
  expect(budget.canAdmitMore()).toBe(true);
});

it("lets a test pin outrank a composition root's selection", () => {
  selectAnalysisViewPageBytesForTesting(1024 * 1024);
  selectAnalysisViewPageBytes(UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES);
  expect(ANALYSIS_VIEW_PAGE_BYTES).toBe(1024 * 1024);
  selectAnalysisViewPageBytesForTesting();
  expect(ANALYSIS_VIEW_PAGE_BYTES).toBe(UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES);
});

it("refuses an allowance that is not a positive safe integer", () => {
  for (const bytes of [0, -1, 1.5, Number.POSITIVE_INFINITY])
    expect(() => selectAnalysisViewPageBytes(bytes)).toThrow(RangeError);
});
