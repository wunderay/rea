import { z } from "zod";

import { MCP_OUTPUT_SCHEMA_PROFILES } from "../contracts/mcpSchemaPresentation.js";
import { optionalSettingParser } from "./optionalSetting.js";

const profileConstraint =
  'REA_MCP_OUTPUT_SCHEMA_PROFILE must be "full" (default), "compact", or "off". The full profile advertises complete output schemas; compact advertises every output schema within a 4,096-byte budget; off omits output schemas. All keep canonical server-side validation and complete structured content.';

/** Select whether tools/list carries bounded output contracts. */
export const mcpOutputSchemaProfileSchema = z.enum(MCP_OUTPUT_SCHEMA_PROFILES, {
  error: profileConstraint,
});

/** Parse the output schema advertisement selection at server composition. */
export const parseMcpOutputSchemaProfile = optionalSettingParser(
  "REA_MCP_OUTPUT_SCHEMA_PROFILE",
  mcpOutputSchemaProfileSchema,
  profileConstraint,
);
