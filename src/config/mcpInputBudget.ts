import { positiveDecimalIntegerSchema } from "../domain/positiveDecimalInteger.js";
import { defaultedNumberSettingParser } from "./optionalSetting.js";

/** Per-call MCP admission policy, not a byte or heap-size guarantee.
 * Unset admits every representable call, as REA did before the allowance
 * existed; operators may select a finite allowance for their workload.
 */
export const DEFAULT_MCP_MAX_INPUT_ELEMENTS = Number.MAX_SAFE_INTEGER;

/** One element is the smallest admission that still accepts a call. */
export const MINIMUM_MCP_MAX_INPUT_ELEMENTS = 1;

/** Combined elements and members must stay exactly representable. */
export const MAXIMUM_MCP_MAX_INPUT_ELEMENTS = Number.MAX_SAFE_INTEGER;

const setting = "REA_MCP_MAX_INPUT_ELEMENTS";
const constraint = `${setting} must be a positive decimal safe integer counting combined array elements and object members; the default is ${String(DEFAULT_MCP_MAX_INPUT_ELEMENTS)}.`;

export const mcpInputBudgetSchema = positiveDecimalIntegerSchema(
  MINIMUM_MCP_MAX_INPUT_ELEMENTS,
  MAXIMUM_MCP_MAX_INPUT_ELEMENTS,
  constraint,
);

/** Invalid resource settings fail explicitly rather than disabling admission. */
export const parseMcpInputBudget = defaultedNumberSettingParser(
  setting,
  mcpInputBudgetSchema,
  constraint,
  DEFAULT_MCP_MAX_INPUT_ELEMENTS,
  (value) => value,
);
