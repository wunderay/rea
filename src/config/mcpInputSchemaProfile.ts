import { z } from "zod";

import { MCP_INPUT_SCHEMA_PROFILES } from "../contracts/mcpSchemaPresentation.js";
import { optionalSettingParser } from "./optionalSetting.js";

const profileConstraint =
  'REA_MCP_INPUT_SCHEMA_PROFILE must be "compact" (default) or "full". The compact profile advertises bounded input schemas; full advertises the complete input guidance. Canonical server-side validation checks every call.';

/** Select the advertised input schema presentation. */
export const mcpInputSchemaProfileSchema = z.enum(MCP_INPUT_SCHEMA_PROFILES, {
  error: profileConstraint,
});

/** Parse the advertised input schema presentation selection. */
export const parseMcpInputSchemaProfile = optionalSettingParser(
  "REA_MCP_INPUT_SCHEMA_PROFILE",
  mcpInputSchemaProfileSchema,
  profileConstraint,
);
