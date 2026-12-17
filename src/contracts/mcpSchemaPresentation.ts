import { ADVERTISED_INPUT_SCHEMA_MAX_BYTES } from "./advertisedDialect.js";
import type {
  AdvertisedToolPresentation,
  RecordedOutputAdvertisement,
} from "./advertisedTool.js";
import {
  FULL_INPUT_SCHEMA_BUDGET_BYTES,
  type CompactInputSchemaPresentation,
} from "./compactInputSchema.js";

export const COMPACT_INPUT_SCHEMA_BUDGET_BYTES =
  ADVERTISED_INPUT_SCHEMA_MAX_BYTES;

export const COMPACT_INPUT_SCHEMA_PRESENTATION: CompactInputSchemaPresentation =
  Object.freeze({ budgetBytes: COMPACT_INPUT_SCHEMA_BUDGET_BYTES });

export const FULL_INPUT_SCHEMA_PRESENTATION: CompactInputSchemaPresentation =
  Object.freeze({ budgetBytes: FULL_INPUT_SCHEMA_BUDGET_BYTES });

export const MCP_INPUT_SCHEMA_PROFILES = ["compact", "full"] as const;

export type McpInputSchemaProfile = (typeof MCP_INPUT_SCHEMA_PROFILES)[number];

export const inputSchemaPresentationForProfile = (
  profile: McpInputSchemaProfile | undefined,
): CompactInputSchemaPresentation =>
  profile === "full"
    ? FULL_INPUT_SCHEMA_PRESENTATION
    : COMPACT_INPUT_SCHEMA_PRESENTATION;

export const COMPACT_OUTPUT_SCHEMA_BUDGET_BYTES = 4 * 1024;

export const MCP_OUTPUT_SCHEMA_PROFILES = ["full", "compact", "off"] as const;

export type McpOutputSchemaProfile =
  (typeof MCP_OUTPUT_SCHEMA_PROFILES)[number];

export const resolveMcpOutputSchemaProfile = (
  profile: McpOutputSchemaProfile | undefined,
): McpOutputSchemaProfile => profile ?? "full";

export const COMPACT_OUTPUT_SCHEMA_PRESENTATION: {
  readonly budgetBytes: number;
} = Object.freeze({ budgetBytes: COMPACT_OUTPUT_SCHEMA_BUDGET_BYTES });

export type RecordedOutputProfile = "recorded" | "recorded-full";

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
