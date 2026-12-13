import { expect, it } from "vitest";
import { createRowByteBudget } from "./analysisViewPageBudget.js";
import { ANALYSIS_VIEW_PAGE_BYTES } from "./analysisViewPageAllowance.js";

it("keeps a page allowance four times the former 1 MiB cap", () => {
  expect(ANALYSIS_VIEW_PAGE_BYTES).toBe(4 * 1024 * 1024);
});

it("admits several megabytes of rows into one page", () => {
  const budget = createRowByteBudget({ rows: [] }, "reject");
  const row = "x".repeat(512 * 1024);
  const admitted = Array.from({ length: 6 }, () => budget.admit(row));
  expect(budget.envelopeFits).toBe(true);
  expect(admitted).toEqual(Array.from({ length: 6 }, () => true));
  expect(budget.canAdmitMore()).toBe(true);
});
