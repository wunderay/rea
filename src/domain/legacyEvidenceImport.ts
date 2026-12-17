import { z } from "zod";

import { isRecord } from "../kernel/isRecord.js";
import { digestCanonicalValue } from "./canonicalDigest.js";
import { digestSchema, prefixedDigestSchema } from "./digests.js";
import {
  computeEvidenceId,
  evidenceSchema,
  evidenceSubject,
  subjectFormatSelects,
  type Evidence,
  type EvidenceSubjectTarget,
} from "./evidence.js";
import {
  EVIDENCE_FORMAT_REVISION,
  evidenceRecordFormat,
  type EarlierEvidenceFormat,
} from "./evidenceFormat.js";
import { jsonValueValidationIssue } from "./jsonValue.js";
import { nulFreeStringSchema } from "./localPath.js";
import { unknownTarget } from "./targetIdentity.js";

/*
 * Converts Evidence records written before format revision 2 into current
 * Evidence, on behalf of the format owner (`evidenceFormat.ts`). Every
 * Evidence reader goes through `parseEvidence` or the bundle parser, which
 * call this module (or `legacyEvidenceBundleImport.ts` for a whole bundle)
 * once at that boundary, so consumers only ever see current Evidence.
 *
 * This module must not import modules that read Evidence schemas at load
 * time: `evidence.ts` imports it, so such a module would see them undefined.
 *
 * Conversion keeps every fact the earlier record committed to. It verifies
 * the original ID under the commitment it was written with, derives
 * `subject.identity` from the earlier subject the way producers build one
 * today, recomputes the ID, and renames references to records converted with
 * it. A fact the earlier format did not record (a subject's selection, a
 * directory's tree digest, an identity for a missing subject) stays an
 * explicit unknown and is named in the record's conversion limitation.
 */

/** The subject every earlier record carried when it named a local file. */
const earlierSubjectSchema = z.strictObject({
  name: z.string().min(1),
  digest: z.strictObject({ sha256: digestSchema }),
  local_path: nulFreeStringSchema,
  format: z.string().min(1),
  architecture: z.string().min(1).nullable(),
});
type EarlierSubject = z.infer<typeof earlierSubjectSchema>;

/**
 * The members conversion rewrites; every other member is carried unchanged
 * and validated by the current record schema.
 */
const earlierRecordSchema = z
  .object({
    evidence_id: prefixedDigestSchema("ev"),
    evidence_format: z.literal(1).optional(),
    subject: earlierSubjectSchema.nullable(),
    evidence_links: z.array(prefixedDigestSchema("ev")),
    imported_from: z
      .never({ error: "An earlier-format record has no imported_from" })
      .optional(),
  })
  .catchall(z.unknown());
export type EarlierRecord = z.infer<typeof earlierRecordSchema>;

const PLACEHOLDER_ID = `ev_${"0".repeat(64)}`;

export const issue = (
  path: readonly PropertyKey[],
  message: string,
): z.ZodError =>
  new z.ZodError([
    { code: "custom", path: [...path], message, input: undefined },
  ]);

export const located = <Value>(
  path: readonly PropertyKey[],
  read: () => Value,
): Value => {
  try {
    return read();
  } catch (cause: unknown) {
    if (!(cause instanceof z.ZodError)) throw cause;
    throw new z.ZodError(
      cause.issues.map((entry) => ({
        ...entry,
        path: [...path, ...entry.path],
      })),
    );
  }
};

const formatLabel = (revision: EarlierEvidenceFormat): string =>
  revision === null ? "unmarked (REA 6.x)" : `format ${String(revision)}`;

/**
 * The IDs an earlier record may carry: the 6.6-and-later commitment, and the
 * earlier one that omitted a null or absent `relationship_coverage` (and an
 * absent 6.0 `analysis_profile`). Each commits to the subject's digest,
 * format and architecture.
 */
const earlierEvidenceIds = (record: EarlierRecord): readonly string[] => {
  const member = (key: string): Record<string, unknown> =>
    Object.hasOwn(record, key) ? { [key]: record[key] } : {};
  const common = {
    subject:
      record.subject === null
        ? null
        : {
            digest: record.subject.digest,
            format: record.subject.format,
            architecture: record.subject.architecture,
          },
    provider: record.provider,
    predicate_type: record.predicate_type,
    operation: record.operation,
    parameters: record.parameters,
    raw_result: record.raw_result,
    normalized_result: record.normalized_result,
    confidence: record.confidence,
    authority: record.authority,
    environment: record.environment,
    limitations: record.limitations,
    locations: record.locations,
    evidence_links: record.evidence_links,
  };
  const coverage = record.relationship_coverage;
  const ids: Record<string, unknown>[] = [
    {
      ...common,
      ...member("analysis_profile"),
      ...(coverage === undefined || coverage === null
        ? {}
        : { relationship_coverage: coverage }),
    },
  ];
  if (
    Object.hasOwn(record, "analysis_profile") &&
    Object.hasOwn(record, "relationship_coverage")
  )
    ids.push({
      ...common,
      analysis_profile: record.analysis_profile,
      relationship_coverage: coverage,
    });
  return ids.map(
    (content) => `ev_${digestCanonicalValue(content, "Evidence")}`,
  );
};

/** The current subject for an earlier one, and what could not be derived. */
const convertSubject = (
  subject: EarlierSubject | null,
): { readonly subject: Evidence["subject"]; readonly note?: string } => {
  if (subject === null)
    return {
      subject: evidenceSubject(unknownTarget("not-observed")),
      note: "The earlier record named no subject, so its target identity is unknown (not observed).",
    };
  const facts = `sha256 ${subject.digest.sha256}, format ${subject.format}, architecture ${String(subject.architecture)}, path ${JSON.stringify(subject.local_path)}`;
  // An earlier directory digest hashed REA's inventory children, not the
  // complete tree a directory identity names.
  if (subject.format === "directory")
    return {
      subject: evidenceSubject(unknownTarget("not-observed")),
      note: `The earlier subject named a directory (${facts}) by a digest that is not a complete directory tree digest, so its target identity is unknown (not observed).`,
    };
  const target: EvidenceSubjectTarget = {
    path: subject.local_path,
    name: subject.name,
    sha256: subject.digest.sha256,
    // The current subject schema owns which formats and architectures exist.
    format: subject.format as EvidenceSubjectTarget["format"],
    ...(subject.architecture === null
      ? {}
      : {
          architecture:
            subject.architecture as EvidenceSubjectTarget["architecture"] &
              string,
        }),
    selection: null,
  };
  try {
    return {
      subject: evidenceSubject(target),
      ...(subjectFormatSelects(subject.format)
        ? {
            note: `The earlier format did not record what this ${subject.format} observation selected inside the file, so the converted identity names no selection.`,
          }
        : {}),
    };
  } catch (cause: unknown) {
    if (!(cause instanceof z.ZodError)) throw cause;
    return {
      subject: evidenceSubject(unknownTarget("unsupported-subject")),
      note: `The earlier subject (${facts}) is not a subject this release admits, so its target identity is unknown.`,
    };
  }
};

/** Replace every string (and object key) naming a renamed ID, sharing unchanged branches. */
const renameIds = (
  value: unknown,
  renamed: ReadonlyMap<string, string>,
): unknown => {
  if (typeof value === "string") return renamed.get(value) ?? value;
  if (Array.isArray(value)) {
    let copy: unknown[] | undefined;
    value.forEach((item, index) => {
      const next = renameIds(item, renamed);
      if (next !== item) (copy ??= [...value])[index] = next;
    });
    return copy ?? value;
  }
  if (!isRecord(value)) return value;
  let changed = false;
  const entries = Object.entries(value).map(([key, item]) => {
    const nextKey = renamed.get(key) ?? key;
    const next = renameIds(item, renamed);
    if (nextKey !== key || next !== item) changed = true;
    return [nextKey, next] as const;
  });
  return changed ? Object.fromEntries(entries) : value;
};

/** Members whose content may name other Evidence. */
export const REFERENCING_MEMBERS = [
  "parameters",
  "raw_result",
  "normalized_result",
  "evidence_links",
] as const;

/** Parse an earlier record's rewritten members after bounding its depth. */
export const readEarlierRecord = (input: unknown): EarlierRecord => {
  // Conversion walks the record recursively; refuse non-JSON or
  // over-deep input first, as the record schema would.
  const invalid = jsonValueValidationIssue(input);
  if (invalid !== undefined) throw issue([], invalid);
  return earlierRecordSchema.parse(input);
};

/** Convert one verified earlier record, renaming references already converted. */
export const convertRecord = (
  record: EarlierRecord,
  revision: EarlierEvidenceFormat,
  renamed: ReadonlyMap<string, string>,
): Evidence => {
  const {
    evidence_id: originalId,
    evidence_format: _format,
    subject: earlierSubject,
    ...members
  } = record;
  const content: Record<string, unknown> = {
    analysis_profile: null,
    relationship_coverage: null,
    ...members,
  };
  let referencesRenamed = false;
  for (const key of REFERENCING_MEMBERS)
    if (Object.hasOwn(content, key)) {
      const next = renameIds(content[key], renamed);
      referencesRenamed ||= next !== content[key];
      content[key] = next;
    }
  const subject = convertSubject(earlierSubject);
  const unconvertedLinks = record.evidence_links.filter(
    (id) => !renamed.has(id),
  );
  const notes = [
    `Converted on read from ${formatLabel(revision)} Evidence; its original Evidence ID was ${originalId}. Format ${String(EVIDENCE_FORMAT_REVISION)} commits Evidence IDs to the subject's target identity, so converted records have new IDs.`,
    ...(subject.note === undefined ? [] : [subject.note]),
    ...(referencesRenamed
      ? ["Its references to records converted with it name their new IDs."]
      : []),
    ...(unconvertedLinks.length === 0
      ? []
      : [
          `Its links to ${unconvertedLinks.join(", ")} keep their earlier-format IDs because those records were not converted with it.`,
        ]),
  ];
  const parsed = evidenceSchema.parse({
    ...content,
    evidence_id: PLACEHOLDER_ID,
    evidence_format: EVIDENCE_FORMAT_REVISION,
    subject: subject.subject,
    limitations: [
      ...(Array.isArray(content.limitations) ? content.limitations : []),
      notes.join(" "),
    ],
    imported_from: { evidence_format: revision, evidence_id: originalId },
  });
  // Shape first, so a malformed record reports its schema issues rather than
  // an ID mismatch.
  if (!earlierEvidenceIds(record).includes(originalId))
    throw issue(
      ["evidence_id"],
      `Evidence semantic identifier does not match its ${formatLabel(revision)} record`,
    );
  const { evidence_id: _placeholder, ...withoutId } = parsed;
  return { ...parsed, evidence_id: computeEvidenceId(withoutId) };
};

/**
 * Convert a standalone Evidence record written before format revision 2.
 * Current records and input that is not a record are returned unchanged.
 * Links to other records keep their earlier IDs, since those records are not
 * converted with it. Throws a `ZodError` for a malformed or tampered earlier
 * record, and the format owner's refusal for a later or malformed revision.
 */
export const importEarlierEvidenceRecord = (input: unknown): unknown => {
  const format = evidenceRecordFormat(input);
  if (format?.kind !== "earlier") return input;
  return convertRecord(readEarlierRecord(input), format.revision, new Map());
};
