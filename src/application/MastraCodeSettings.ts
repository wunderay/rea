export const MASTRACODE_DISABLE_MCP = "MASTRACODE_DISABLE_MCP";

// Mastra Code reads the switch with the same truthy set for its other
// MASTRACODE_DISABLE_* variables, so "0" and "false" leave MCP enabled.
const truthy = new Set(["1", "true", "yes", "on"]);

export const mastracodeMcpDisabled = (
  environment: Readonly<NodeJS.ProcessEnv>,
): boolean => {
  const value = environment[MASTRACODE_DISABLE_MCP]?.trim().toLowerCase();
  return value !== undefined && truthy.has(value);
};
