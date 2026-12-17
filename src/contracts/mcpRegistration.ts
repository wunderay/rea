import { z } from "zod";
import { processArgumentSchema } from "../domain/process/processArgument.js";

/** REA-owned registration options; commands are launch data, never helper acquisition. */
export const mcpRegistrationOptionsSchema = z.object({
  agent: z
    .array(z.string())
    .optional()
    .describe(
      "Select client IDs or documented aliases; repeat --agent to select more than one.",
    ),
  command: processArgumentSchema
    .min(1)
    .optional()
    .describe(
      "Stdio launcher text: space-separated words, single/double quote fragments, literal backslashes. Empty quoted arguments are preserved; NUL is rejected. A single HTTP(S) URL registers a remote MCP server over Streamable HTTP; URLs with credentials are rejected.",
    ),
  noGlobal: z
    .boolean()
    .optional()
    .describe(
      "Write only project-scoped client settings; reject selections requiring global writes.",
    ),
});
const permissionsSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("verified_posix_modes"),
    directoryMode: z.literal(0o700),
    fileMode: z.literal(0o600),
  }),
  z.object({
    kind: z.literal("requested_windows_modes"),
    requestedDirectoryMode: z.literal(0o700),
    requestedFileMode: z.literal(0o600),
    aclVerification: z.literal("unavailable"),
  }),
]);
const labels = {
  client: z.string(),
  config_path: z.string(),
  scope: z.enum(["global", "project"]),
  permissions: permissionsSchema.optional(),
};
const clientOutcomeSchema = z.discriminatedUnion("status", [
  z.object({
    ...labels,
    status: z.literal("configured"),
    backup_path: z.string().optional(),
  }),
  z.object({ ...labels, status: z.literal("unchanged") }),
  z.object({
    ...labels,
    status: z.literal("failed"),
    error: z.looseObject({
      code: z.string(),
      message: z.string(),
      reason: z.string(),
    }),
  }),
  z.object({ ...labels, status: z.literal("not_started") }),
]);
const reportCompletion = {
  name: z.literal("rea"),
  ok: z.boolean(),
  clients: z.array(clientOutcomeSchema),
};
/** A local launcher's exact selected argv and every selected client's completion. */
export const mcpStdioRegistrationReportSchema = z.object({
  ...reportCompletion,
  command: z.string().min(1),
  args: z.array(z.string()),
});
/** A remote server's exact selected URL and every selected client's completion. */
export const mcpRemoteRegistrationReportSchema = z.object({
  ...reportCompletion,
  transport: z.literal("http"),
  url: z.string().min(1),
});
/** Every selected client's completion, including partial work. */
export const mcpRegistrationReportSchema = z.union([
  mcpStdioRegistrationReportSchema,
  mcpRemoteRegistrationReportSchema,
]);
export type McpRegistrationReport = z.infer<typeof mcpRegistrationReportSchema>;
