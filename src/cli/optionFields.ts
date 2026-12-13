import { z } from "zod";

/**
 * How a command's option schema field is spelled and typed on the command
 * line. Options are advertised as `--kebab-case`, except `--evidence_output`. Help,
 * completion and argument parsing read fields through these helpers so the
 * spelling and the unwrapped type have one owner.
 */

/** The `--flag` spelling of an option key, without the dashes. */
export const optionFlagName = (key: string): string =>
  key === "evidence_output"
    ? key
    : key
        .replaceAll("_", "-")
        .replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);

/**
 * Resolve the advertised spelling first, then accept the earlier spellings:
 * legacy underscore keys, the camelCase schema key (`--maxRows`), and
 * `--evidence-bundle` for a command whose Evidence output is
 * `--evidence_output`, unless the command declares that flag itself.
 */
export const optionKeysByFlag = (
  keys: readonly string[],
): ReadonlyMap<string, string> => {
  const flags = new Map(keys.map((key) => [optionFlagName(key), key]));
  for (const key of keys) {
    if (key.includes("_") && !flags.has(key)) flags.set(key, key);
    const camel = key.replaceAll(/_([a-z0-9])/gu, (_match, letter: string) =>
      letter.toUpperCase(),
    );
    if (!flags.has(camel)) flags.set(camel, key);
  }
  if (keys.includes("evidence_output") && !flags.has("evidence-bundle"))
    flags.set("evidence-bundle", "evidence_output");
  return flags;
};

/** The declared type below optional, default, nullable and similar wrappers. */
export const declaredOptionType = (field: z.ZodType): z.ZodType => {
  let current = field;
  for (
    let inner: unknown = Reflect.get(current.def, "innerType");
    inner instanceof z.ZodType;
    inner = Reflect.get(current.def, "innerType")
  )
    current = inner;
  return current;
};

/** A count option (`.meta({ count: true })`) adds one per occurrence. */
export const isCountOption = (field: z.ZodType): boolean =>
  field.meta()?.count === true;
