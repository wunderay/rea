import { z } from "zod";

export const optionFlagName = (key: string): string =>
  key === "evidence_output"
    ? key
    : key
        .replaceAll("_", "-")
        .replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);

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

export const isCountOption = (field: z.ZodType): boolean =>
  field.meta()?.count === true;
