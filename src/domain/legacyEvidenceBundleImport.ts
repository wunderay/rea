import { z } from "zod";

import { isRecord } from "../kernel/isRecord.js";
import { evidenceSchema, type Evidence } from "./evidence.js";
import {
  evidenceBundleFormat,
  evidenceRecordFormat,
  type EarlierEvidenceFormat,
  type EvidenceFormatDecision,
} from "./evidenceFormat.js";
import {
  convertRecord,
  issue,
  located,
  readEarlierRecord,
  REFERENCING_MEMBERS,
  type EarlierRecord,
} from "./legacyEvidenceImport.js";
import {
  remapResidualUnknownRevision,
  renamedResidualUnknownId,
  residualUnknownSchema,
  type ResidualUnknown,
} from "./residualUnknown.js";
import { InvalidResidualUnknownGraphError } from "./residualUnknownGraphError.js";

/*
 * Converts a whole Evidence bundle written before format revision 2 (or a
 * current bundle carrying earlier records) for the bundle parser. Records are
 * converted by `legacyEvidenceImport.ts` in reference order, so each record
 * names the new IDs of the records it references; residual unknowns are
 * renamed and their revision chains rebuilt.
 */

/**
 * Sections every published earlier bundle carried (REA 6.0 through format 1);
 * manifests are rebuilt from records, but their presence marks a real bundle.
 */
const REQUIRED_EARLIER_BUNDLE_SECTIONS = [
  "artifacts",
  "providers",
  "environments",
  "scenarios",
  "captures",
  "unknowns",
  "records",
] as const;

/** Members an earlier bundle may carry; manifests are rebuilt from records. */
const EARLIER_BUNDLE_SECTIONS = new Set([
  "evidence_format",
  "artifacts",
  "providers",
  "environments",
  "scenarios",
  "captures",
  "unknowns",
  "records",
]);

/** Collect every string (and object key) that is one of the given IDs. */
const referencedIds = (
  value: unknown,
  ids: ReadonlySet<string>,
  found: Set<string>,
): void => {
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const next = pending.pop();
    if (typeof next === "string") {
      if (ids.has(next)) found.add(next);
    } else if (Array.isArray(next)) pending.push(...(next as unknown[]));
    else if (isRecord(next))
      for (const [key, item] of Object.entries(next)) {
        if (ids.has(key)) found.add(key);
        pending.push(item);
      }
  }
};

/** Records and unknowns of a converted bundle, ready for the bundle builder. */
export interface ImportedEvidenceBundle {
  readonly records: readonly Evidence[];
  readonly unknowns: readonly ResidualUnknown[];
}

interface EarlierNode {
  readonly index: number;
  readonly record: EarlierRecord;
  readonly revision: EarlierEvidenceFormat;
}

/** Order conversion so each record follows the records and unknowns it names. */
const conversionOrder = (
  nodes: ReadonlyMap<string, readonly string[]>,
): readonly string[] => {
  const order: string[] = [];
  const state = new Map<string, "visiting" | "done">();
  for (const root of nodes.keys()) {
    if (state.has(root)) continue;
    const stack: { id: string; next: number }[] = [{ id: root, next: 0 }];
    state.set(root, "visiting");
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      if (frame === undefined) break;
      const dependencies = nodes.get(frame.id) ?? [];
      const dependency = dependencies[frame.next];
      frame.next += 1;
      if (dependency === undefined) {
        state.set(frame.id, "done");
        order.push(frame.id);
        stack.pop();
      } else if (state.get(dependency) === "visiting")
        // Verified content-addressed records cannot name each other in a
        // cycle; only altered input reaches this.
        throw issue(
          ["records"],
          `Earlier-format Evidence ${dependency} is part of a reference cycle, which content-addressed records cannot form`,
        );
      else if (!state.has(dependency)) {
        state.set(dependency, "visiting");
        stack.push({ id: dependency, next: 0 });
      }
    }
  }
  return order;
};

/** Verify each unknown history's revision chain before it is rewritten. */
const unknownHistories = (
  unknowns: readonly ResidualUnknown[],
): ReadonlyMap<string, readonly ResidualUnknown[]> => {
  const histories = new Map<string, ResidualUnknown[]>();
  for (const unknown of unknowns) {
    const history = histories.get(unknown.unknown_id);
    if (history === undefined) histories.set(unknown.unknown_id, [unknown]);
    else history.push(unknown);
  }
  for (const [id, history] of histories) {
    history.sort((left, right) => left.revision - right.revision);
    for (const [index, revision] of history.entries())
      if (
        index > 0 &&
        revision.previous_revision_digest !==
          history[index - 1]?.revision_digest
      )
        throw new InvalidResidualUnknownGraphError({
          kind: "revision_chain",
          unknown_id: id,
        });
  }
  return histories;
};

const earlierBundleSections = (input: Record<string, unknown>): void => {
  const unexpected = Object.keys(input).filter(
    (key) => !EARLIER_BUNDLE_SECTIONS.has(key),
  );
  if (unexpected.length > 0)
    throw new z.ZodError([
      {
        code: "unrecognized_keys",
        keys: unexpected,
        path: [],
        message: `Unrecognized earlier-format bundle members: ${unexpected.join(", ")}`,
        input,
      },
    ]);
  const missing = REQUIRED_EARLIER_BUNDLE_SECTIONS.filter(
    (key) => !Array.isArray(input[key]),
  );
  if (missing.length > 0)
    throw new z.ZodError(
      missing.map((key) => ({
        code: "invalid_type" as const,
        expected: "array" as const,
        path: [key],
        message: `Earlier-format bundle section ${key} must be an array`,
        input: input[key],
      })),
    );
};

/**
 * Read each earlier record in a bundle, grouped by original ID. An unmarked
 * record takes the bundle's revision: in a format-1 bundle it was written in
 * format 1.
 */
const earlierRecordNodes = (
  records: readonly unknown[],
  formats: readonly (EvidenceFormatDecision | undefined)[],
  bundleRevision: EarlierEvidenceFormat,
): ReadonlyMap<string, readonly EarlierNode[]> => {
  const earlier = new Map<string, EarlierNode[]>();
  records.forEach((input, index) => {
    const format = formats[index];
    if (format?.kind === "current") return;
    const revision = format?.revision ?? bundleRevision;
    const record = located(["records", index], () => readEarlierRecord(input));
    const nodes = earlier.get(record.evidence_id) ?? [];
    nodes.push({ index, record, revision });
    earlier.set(record.evidence_id, nodes);
  });
  return earlier;
};

/**
 * Convert earlier records after everything they name, renaming as each one
 * gets its new ID. Only a comparison-scoped unknown's ID commits to an
 * Evidence ID, so such an unknown is renamed after its comparison record and
 * before records that name it.
 */
const convertInReferenceOrder = (
  earlier: ReadonlyMap<string, readonly EarlierNode[]>,
  unknowns: readonly ResidualUnknown[],
): {
  readonly renamed: ReadonlyMap<string, string>;
  readonly converted: ReadonlyMap<number, Evidence>;
} => {
  const scopedUnknowns = new Map<string, ResidualUnknown>();
  for (const unknown of unknowns) {
    const scope = unknown.comparison_conclusion_scope;
    if (scope !== undefined && earlier.has(scope.comparison_evidence_id))
      scopedUnknowns.set(unknown.unknown_id, unknown);
  }
  const renamable = new Set([...earlier.keys(), ...scopedUnknowns.keys()]);
  const dependencies = new Map<string, readonly string[]>();
  for (const [id, nodes] of earlier) {
    const found = new Set<string>();
    for (const { record } of nodes)
      for (const key of REFERENCING_MEMBERS)
        referencedIds(record[key], renamable, found);
    found.delete(id);
    dependencies.set(id, [...found]);
  }
  for (const [id, unknown] of scopedUnknowns)
    dependencies.set(id, [
      unknown.comparison_conclusion_scope?.comparison_evidence_id ?? "",
    ]);

  const renamed = new Map<string, string>();
  const converted = new Map<number, Evidence>();
  for (const id of conversionOrder(dependencies)) {
    const unknown = scopedUnknowns.get(id);
    if (unknown !== undefined)
      renamed.set(
        id,
        renamedResidualUnknownId(unknown, (old) => renamed.get(old) ?? old),
      );
    for (const node of earlier.get(id) ?? []) {
      const record = located(["records", node.index], () =>
        convertRecord(node.record, node.revision, renamed),
      );
      converted.set(node.index, record);
      renamed.set(id, record.evidence_id);
    }
  }
  return { renamed, converted };
};

/** Rewrite every unknown revision for renamed IDs, re-chaining each history. */
const rechainUnknowns = (
  unknowns: readonly ResidualUnknown[],
  rename: (id: string) => string,
): ResidualUnknown[] => {
  const rewritten: ResidualUnknown[] = [];
  for (const history of unknownHistories(unknowns).values()) {
    let previous: string | null = null;
    for (const revision of history) {
      const next = remapResidualUnknownRevision(revision, rename, previous);
      rewritten.push(next);
      previous = next.revision_digest;
    }
  }
  return rewritten;
};

/**
 * Convert a bundle written before format revision 2, or a current bundle that
 * carries records from an earlier one. Returns undefined when nothing needs
 * conversion (a current bundle of current records, or input that is not a
 * bundle). Earlier records are verified and converted in reference order;
 * references to them in other converted records and in residual unknowns are
 * renamed, and unknown revisions are re-chained. Manifests are rebuilt by the
 * bundle builder from the converted records.
 */
export const importEarlierEvidenceBundle = (
  input: unknown,
): ImportedEvidenceBundle | undefined => {
  const bundleFormat = evidenceBundleFormat(input);
  if (
    bundleFormat === undefined ||
    !isRecord(input) ||
    !Array.isArray(input.records)
  )
    return undefined;
  const recordFormats: (EvidenceFormatDecision | undefined)[] =
    input.records.map((record, index) =>
      located(["records", index], () => evidenceRecordFormat(record)),
    );
  if (
    bundleFormat.kind === "current" &&
    recordFormats.every((format) => format?.kind !== "earlier")
  )
    return undefined;
  if (bundleFormat.kind === "earlier") earlierBundleSections(input);
  const records: unknown[] = input.records;
  const unknowns = located(["unknowns"], () =>
    z.array(residualUnknownSchema).parse(input.unknowns),
  );

  const earlier = earlierRecordNodes(
    records,
    recordFormats,
    bundleFormat.kind === "earlier" ? bundleFormat.revision : null,
  );
  const { renamed, converted } = convertInReferenceOrder(earlier, unknowns);
  return {
    records: records.map(
      (record, index) =>
        converted.get(index) ??
        located(["records", index], () => evidenceSchema.parse(record)),
    ),
    unknowns: rechainUnknowns(unknowns, (id) => renamed.get(id) ?? id),
  };
};
