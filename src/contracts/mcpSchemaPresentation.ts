import { ADVERTISED_INPUT_SCHEMA_MAX_BYTES } from "./advertisedDialect.js";
import type {
  AdvertisedToolPresentation,
  RecordedOutputAdvertisement,
} from "./advertisedTool.js";
import {
  FULL_INPUT_SCHEMA_BUDGET_BYTES,
  type CompactInputSchemaPresentation,
} from "./compactInputSchema.js";

// The presentations REA's MCP catalog advertises. Configuration parses the
// caller's selection into these names; the catalog identity, servers and
// client verifiers present schemas through them.

/** The compact presentation fits the portable dialect's per-tool size cap. */
export const COMPACT_INPUT_SCHEMA_BUDGET_BYTES =
  ADVERTISED_INPUT_SCHEMA_MAX_BYTES;

/**
 * The one advertised input presentation. Every server, identity and recorded
 * catalog presents input schemas through it; canonical validators still
 * check every call.
 */
export const COMPACT_INPUT_SCHEMA_PRESENTATION: CompactInputSchemaPresentation =
  Object.freeze({ budgetBytes: COMPACT_INPUT_SCHEMA_BUDGET_BYTES });

/** The `full` input presentation: complete advertised input guidance. */
export const FULL_INPUT_SCHEMA_PRESENTATION: CompactInputSchemaPresentation =
  Object.freeze({ budgetBytes: FULL_INPUT_SCHEMA_BUDGET_BYTES });

/** The input schema advertisements a catalog can select. */
export const MCP_INPUT_SCHEMA_PROFILES = ["compact", "full"] as const;

export type McpInputSchemaProfile = (typeof MCP_INPUT_SCHEMA_PROFILES)[number];

/** Resolve the selected input advertisement; compact stays the default. */
export const inputSchemaPresentationForProfile = (
  profile: McpInputSchemaProfile | undefined,
): CompactInputSchemaPresentation =>
  profile === "full"
    ? FULL_INPUT_SCHEMA_PRESENTATION
    : COMPACT_INPUT_SCHEMA_PRESENTATION;

/**
 * Per-schema budget for compact output advertisements. Output contracts are
 * larger than input contracts across the catalog, and the complete frame is
 * what a frame-capped host rejects. Measured on the complete contract catalog
 * with the default compact input profile, 4 KiB bounds the output
 * advertisement to ~276 KiB and the complete `tools/list` response to
 * ~577 KiB, leaving margin under the one-megabyte frame reported in #2512. A
 * larger budget admits substantially more full contracts; a much smaller one
 * drops first-level property guidance for nearly every tool.
 */
export const COMPACT_OUTPUT_SCHEMA_BUDGET_BYTES = 4 * 1024;

/** The output schema advertisements a catalog can select. */
export const MCP_OUTPUT_SCHEMA_PROFILES = ["full", "compact", "off"] as const;

export type McpOutputSchemaProfile =
  (typeof MCP_OUTPUT_SCHEMA_PROFILES)[number];

/**
 * Resolve the selected advertisement. Complete output schemas are advertised
 * unless a caller selects `compact` or `off`.
 */
export const resolveMcpOutputSchemaProfile = (
  profile: McpOutputSchemaProfile | undefined,
): McpOutputSchemaProfile => profile ?? "full";

/** The one bounded output advertisement, selected by `compact`. */
export const COMPACT_OUTPUT_SCHEMA_PRESENTATION: {
  readonly budgetBytes: number;
} = Object.freeze({ budgetBytes: COMPACT_OUTPUT_SCHEMA_BUDGET_BYTES });

/**
 * Build-recorded output advertisements: `recorded` serves recorded compact
 * schemas, `recorded-full` recorded complete schemas.
 */
export type RecordedOutputProfile = "recorded" | "recorded-full";

/** How REA's MCP catalog advertises its tools for a selected output profile. */
export const advertisedToolPresentation = (
  outputSchemaProfile: McpOutputSchemaProfile | RecordedOutputProfile,
  input: CompactInputSchemaPresentation = COMPACT_INPUT_SCHEMA_PRESENTATION,
  recordedTools?: ReadonlySet<string>,
): AdvertisedToolPresentation => ({
  input: { budgetBytes: input.budgetBytes },
  output: advertisedOutputPresentation(outputSchemaProfile, recordedTools),
});

const advertisedOutputPresentation = (
  outputSchemaProfile: McpOutputSchemaProfile | RecordedOutputProfile,
  recordedTools: ReadonlySet<string> | undefined,
): AdvertisedToolPresentation["output"] => {
  if (outputSchemaProfile === "full") return "canonical";
  if (outputSchemaProfile === "compact")
    return COMPACT_OUTPUT_SCHEMA_PRESENTATION;
  if (outputSchemaProfile === "off") return undefined;
  const recorded: RecordedOutputAdvertisement = {
    recordedTools: recordedTools ?? new Set<string>(),
    live:
      outputSchemaProfile === "recorded-full"
        ? "canonical"
        : COMPACT_OUTPUT_SCHEMA_PRESENTATION,
  };
  return recorded;
};
