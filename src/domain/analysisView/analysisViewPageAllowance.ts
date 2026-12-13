/**
 * Bytes one analysis-view page may hold before it continues on the next page.
 *
 * The allowance is a delivery budget, not an admission limit: a collection
 * larger than one page is still returned whole across pages. Its size follows
 * the channel that carries the page:
 *
 * - MCP: two fifths of the effective `REA_MCP_MAX_RESPONSE_BYTES`, because a
 *   page travels twice (structured content and its text rendering) inside one
 *   response. The default 10 MiB response gives a 4 MiB page; raising the
 *   response budget raises the page with it, without a separate setting.
 * - CLI: unlimited, because no transport frame bounds a terminal or file result.
 * - `REA_ANALYSIS_VIEW_PAGE_BYTES` overrides either, as a byte count or
 *   `unlimited`.
 *
 * Until a composition root selects one, the MCP default applies.
 */
export const DEFAULT_ANALYSIS_VIEW_PAGE_BYTES = 4 * 1024 * 1024;

/** Smallest selectable allowance; a single row larger than a page still has its own contract. */
export const MINIMUM_ANALYSIS_VIEW_PAGE_BYTES = 1;

/** A page with no byte bound; collections return on one page. */
export const UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES = Number.MAX_SAFE_INTEGER;

/**
 * The page allowance that leaves room for a page twice in one MCP response.
 * A real response budget is at least 10 MiB, so the default page is also the
 * smallest; a smaller in-process delivery keeps the default page.
 */
export const analysisViewPageBytesForResponseBudget = (
  responseBytes: number,
): number =>
  Math.max(DEFAULT_ANALYSIS_VIEW_PAGE_BYTES, Math.floor(responseBytes / 5) * 2);

const allowanceText = (bytes: number): string =>
  bytes >= UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES
    ? "The unlimited analysis-view page allowance"
    : `The ${bytes.toLocaleString("en-US")}-byte analysis-view page allowance`;

let selectedBytes = DEFAULT_ANALYSIS_VIEW_PAGE_BYTES;
let testingBytes: number | undefined;

// Live bindings, read by every page owner at the moment it sizes a page.
export let ANALYSIS_VIEW_PAGE_BYTES = DEFAULT_ANALYSIS_VIEW_PAGE_BYTES;
export let ANALYSIS_VIEW_PAGE_ALLOWANCE = allowanceText(
  DEFAULT_ANALYSIS_VIEW_PAGE_BYTES,
);

const publish = (): void => {
  ANALYSIS_VIEW_PAGE_BYTES = testingBytes ?? selectedBytes;
  ANALYSIS_VIEW_PAGE_ALLOWANCE = allowanceText(ANALYSIS_VIEW_PAGE_BYTES);
};

/** Composition roots select the allowance for the channel they serve. */
export const selectAnalysisViewPageBytes = (bytes: number): void => {
  if (!Number.isSafeInteger(bytes) || bytes < MINIMUM_ANALYSIS_VIEW_PAGE_BYTES)
    throw new RangeError(
      `Analysis-view page allowance must be a positive safe integer, not ${String(bytes)}.`,
    );
  selectedBytes = bytes;
  publish();
};

/**
 * Test seam: pin an allowance, or release the pin with no argument. A pinned
 * allowance outranks a composition root's selection, so page-splitting tests
 * keep their small pages when they build a CLI or server.
 */
export const selectAnalysisViewPageBytesForTesting = (bytes?: number): void => {
  testingBytes = bytes;
  publish();
};
