import { z } from "zod";

import {
  MINIMUM_ANALYSIS_VIEW_PAGE_BYTES,
  UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES,
  analysisViewPageBytesForResponseBudget,
} from "../domain/analysisView/analysisViewPageAllowance.js";
import { positiveDecimalIntegerSchema } from "../domain/positiveDecimalInteger.js";
import { ok } from "../domain/result.js";
import { optionalSettingParser } from "./optionalSetting.js";

export const ANALYSIS_VIEW_PAGE_BYTES_SETTING = "REA_ANALYSIS_VIEW_PAGE_BYTES";

const constraint = `${ANALYSIS_VIEW_PAGE_BYTES_SETTING} must be a positive decimal integer byte count or "unlimited". Over MCP, a page larger than two fifths of REA_MCP_MAX_RESPONSE_BYTES can exceed one response and be refused by the transport instead of paged.`;

/** A byte count, or `unlimited` for one page per collection. */
export const analysisViewPageBytesSchema = z.union([
  z.literal("unlimited").transform(() => UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES),
  positiveDecimalIntegerSchema(
    MINIMUM_ANALYSIS_VIEW_PAGE_BYTES,
    UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES,
    constraint,
  ),
]);

const parseOverride = optionalSettingParser(
  ANALYSIS_VIEW_PAGE_BYTES_SETTING,
  analysisViewPageBytesSchema,
  constraint,
);

/** CLI pages: unlimited unless the launch environment selects a bound. */
export const parseCliAnalysisViewPageBytes = (
  environment: Readonly<Record<string, string | undefined>>,
) => {
  const parsed = parseOverride(environment[ANALYSIS_VIEW_PAGE_BYTES_SETTING]);
  return parsed.ok
    ? ok(parsed.value ?? UNLIMITED_ANALYSIS_VIEW_PAGE_BYTES)
    : parsed;
};

/** MCP pages: sized to the response budget unless the environment overrides it. */
export const parseMcpAnalysisViewPageBytes = (
  environment: Readonly<Record<string, string | undefined>>,
  maximumResponseBytes: number,
) => {
  const parsed = parseOverride(environment[ANALYSIS_VIEW_PAGE_BYTES_SETTING]);
  return parsed.ok
    ? ok(
        parsed.value ??
          analysisViewPageBytesForResponseBudget(maximumResponseBytes),
      )
    : parsed;
};
