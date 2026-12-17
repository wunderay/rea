import { appendAll } from "../domain/appendAll.js";
import { err, ok, type Result } from "../domain/result.js";

export type OutputFilterSegment =
  | { readonly key: string }
  | { readonly index: number }
  | { readonly start: number; readonly end: number };

export type OutputFilterPath = readonly OutputFilterSegment[];

export interface OutputFilterError {
  readonly kind:
    | "unclosed_slice"
    | "extra_slice_bounds"
    | "invalid_slice_bound";
}

const splitPaths = (expression: string): string[] => {
  const paths: string[] = [];
  let current = "";
  let inSlice = false;
  for (const character of expression) {
    if (character === "[") inSlice = true;
    else if (character === "]") inSlice = false;
    if (character === "," && !inSlice) {
      paths.push(current);
      current = "";
    } else current += character;
  }
  if (current !== "") paths.push(current);
  return paths;
};

const keySegments = (text: string): OutputFilterSegment[] =>
  text
    .split(".")
    .filter((key) => key !== "")
    .map((key) => ({ key }));

const parsePath = (
  text: string,
): Result<OutputFilterSegment[], OutputFilterError> => {
  const segments: OutputFilterSegment[] = [];
  let remaining = text;
  while (remaining.length > 0) {
    const open = remaining.indexOf("[");
    if (open === -1) {
      appendAll(segments, keySegments(remaining));
      break;
    }
    const close = remaining.indexOf("]", open);
    if (close === -1) return err({ kind: "unclosed_slice" });
    appendAll(segments, keySegments(remaining.slice(0, open)));
    const bounds = remaining.slice(open + 1, close).split(",");
    if (bounds.length > 2) return err({ kind: "extra_slice_bounds" });
    const [rawStart = "", rawEnd] = bounds;
    const numericBound = (value: string): number | undefined => {
      const bound = Number(value);
      return Number.isNaN(bound) ? undefined : bound;
    };
    const start = rawStart.trim() === "" ? 0 : numericBound(rawStart);
    const end =
      rawEnd === undefined || rawEnd.trim() === ""
        ? Infinity
        : numericBound(rawEnd);
    const legacyStart =
      rawStart.startsWith("[") && !Number.isNaN(Number(rawStart.slice(1)));
    const invalidStart = start === undefined && !legacyStart;
    const invalidEnd =
      rawEnd !== undefined && rawEnd.trim() !== "" && end === undefined;
    if (invalidStart || invalidEnd) return err({ kind: "invalid_slice_bound" });
    const isIndex = bounds.length === 1 && rawStart.trim() !== "";
    segments.push(
      isIndex
        ? { index: Math.trunc(start ?? Number.NaN) }
        : {
            start: start ?? Number.NaN,
            end:
              rawEnd === undefined || rawEnd.trim() === ""
                ? Infinity
                : (end ?? Number.NaN),
          },
    );
    remaining = remaining.slice(close + 1);
    if (remaining.startsWith(".")) remaining = remaining.slice(1);
  }
  return ok(segments);
};

export const parseOutputFilter = (
  expression: string,
): Result<OutputFilterPath[], OutputFilterError> => {
  const paths: OutputFilterPath[] = [];
  for (const text of splitPaths(expression)) {
    const path = parsePath(text);
    if (!path.ok) return path;
    paths.push(path.value);
  }
  return ok(paths);
};
