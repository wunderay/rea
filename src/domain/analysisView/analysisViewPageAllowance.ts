/**
 * Analysis-view pages are four times the former 1 MiB allowance, so ordinary
 * collections return whole. A page and its text rendering still fit the
 * default 10 MiB MCP response, so a large collection keeps paging instead of
 * being refused at the transport.
 */
const SHIPPED_ANALYSIS_VIEW_PAGE_BYTES = 4 * 1024 * 1024;

const allowanceText = (bytes: number): string =>
  `The ${bytes.toLocaleString("en-US")}-byte analysis-view page allowance`;

// Live bindings, so page-splitting tests can exercise a small allowance
// without building fixtures of the shipped size.
export let ANALYSIS_VIEW_PAGE_BYTES = SHIPPED_ANALYSIS_VIEW_PAGE_BYTES;
export let ANALYSIS_VIEW_PAGE_ALLOWANCE = allowanceText(
  SHIPPED_ANALYSIS_VIEW_PAGE_BYTES,
);

/** Test seam: select a page allowance, or restore the shipped one. */
export const selectAnalysisViewPageBytesForTesting = (
  bytes: number = SHIPPED_ANALYSIS_VIEW_PAGE_BYTES,
): void => {
  ANALYSIS_VIEW_PAGE_BYTES = bytes;
  ANALYSIS_VIEW_PAGE_ALLOWANCE = allowanceText(bytes);
};
