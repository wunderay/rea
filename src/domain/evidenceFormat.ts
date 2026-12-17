import { z } from "zod";

import { isRecord } from "../kernel/isRecord.js";
import { ParseFailureError, unsupportedInput } from "./parseFailure.js";

/**
 * The Evidence format revision this REA release writes.
 *
 * This module owns Evidence format evolution. A bundle and each record declare
 * their revision in `evidence_format`. Readers admit the current revision and
 * convert an earlier one on read (`legacyEvidenceImport.ts`), so every reader
 * sees only current Evidence; a later or malformed revision is refused once,
 * with {@link LATER_EVIDENCE_FORMAT_GUIDANCE}. A field added after a revision
 * is optional only while its revision note below names it, and becomes
 * required when the revision advances.
 *
 * Unmarked: bundles and records without `evidence_format` (REA 6.x and
 * earlier). The subject is `null` or `{name, digest: {sha256}, local_path,
 * format, architecture}`, and the Evidence ID commits to the subject's digest,
 * format and architecture. Records from before 6.6 omitted a null or absent
 * `relationship_coverage` from that commitment, and 6.0 records may omit
 * `analysis_profile`.
 *
 * Revision 1: the first marked format. The bundle declares
 * `evidence_format: 1`; its records keep the unmarked record shape and
 * identity, and the 6.7-era artifact inventory summary identities are no
 * longer rebuilt.
 *
 * Revision 2: the Evidence subject names its target identity
 * (`subject.identity`). The Evidence ID
 * commits to that identity, including its kind and selection, instead of the
 * subject's digest, format and architecture, so every Evidence ID changes.
 * Each record also declares `evidence_format`, so a standalone record names
 * its format too.
 * Format-2 records produced before `limited_directions` became required on
 * live provider replies may omit `relationship_coverage.limited_directions` on
 * `partial` and `unknown` coverage; `evidenceRelationshipCoverageSchema`
 * continues to read them with their original Evidence IDs until the revision
 * advances.
 * Converting an unmarked or revision-1 record verifies its original ID under
 * the commitment it was written with, derives `subject.identity` from the
 * earlier subject, recomputes the ID, remaps references to converted records,
 * and records the original format and ID in `imported_from` and a limitation.
 */
export const EVIDENCE_FORMAT_REVISION = 2;

/** An earlier revision this release converts on read; null is unmarked (REA 6.x). */
export type EarlierEvidenceFormat = 1 | null;

/** Recovery for Evidence whose results this release cannot reuse. */
export const RECREATE_EVIDENCE_GUIDANCE =
  "Recreate observations with the current REA release.";

/** Recovery for Evidence declaring a revision this release does not read. */
export const LATER_EVIDENCE_FORMAT_GUIDANCE =
  "Read it with the REA release that wrote it or a later one, or recreate the observations with this release.";

/** A bundle or record member naming the format revision it was written in. */
export const evidenceFormatSchema = z.literal(EVIDENCE_FORMAT_REVISION, {
  error: `evidence_format must be ${String(EVIDENCE_FORMAT_REVISION)}. Evidence bundle and record readers convert format 1 and unmarked Evidence; a copy nested in another document is not converted.`,
});

/** The ParseFailure format names for an Evidence bundle and a standalone record. */
const EVIDENCE_BUNDLE_FORMAT = "evidence-bundle";
const EVIDENCE_RECORD_FORMAT = "evidence-record";

/** A bundle or record written in a format this release does not read. */
export type UnsupportedEvidenceFormat = ParseFailureError<"unsupported">;

/** Recognize this module's refusal of Evidence from another format. */
export const isUnsupportedEvidenceFormat = (
  cause: unknown,
): cause is UnsupportedEvidenceFormat =>
  cause instanceof ParseFailureError &&
  cause.kind === "unsupported" &&
  (cause.failure.format === EVIDENCE_BUNDLE_FORMAT ||
    cause.failure.format === EVIDENCE_RECORD_FORMAT);

/** How a reader takes a bundle or record: as written, or converted on read. */
export type EvidenceFormatDecision =
  | { readonly kind: "current" }
  | { readonly kind: "earlier"; readonly revision: EarlierEvidenceFormat };

const CURRENT: EvidenceFormatDecision = { kind: "current" };

const decideFormat = (
  input: object,
  format: typeof EVIDENCE_BUNDLE_FORMAT | typeof EVIDENCE_RECORD_FORMAT,
  noun: string,
): EvidenceFormatDecision => {
  const found: unknown = Reflect.get(input, "evidence_format");
  if (found === EVIDENCE_FORMAT_REVISION) return CURRENT;
  if (found === undefined) return { kind: "earlier", revision: null };
  if (found === 1) return { kind: "earlier", revision: 1 };
  const declared =
    typeof found === "number" &&
    Number.isInteger(found) &&
    found > EVIDENCE_FORMAT_REVISION
      ? `declares format ${String(found)}, written by a later REA release`
      : `declares evidence_format ${JSON.stringify(found) ?? String(found)}, which is not a format revision`;
  throw unsupportedInput(
    format,
    `This ${noun} ${declared}. This REA release reads format ${String(EVIDENCE_FORMAT_REVISION)} and converts format 1 and unmarked (REA 6.x) Evidence on read. ${LATER_EVIDENCE_FORMAT_GUIDANCE}`,
    { field: "evidence_format", undecodedContent: true },
  );
};

/** Members every Evidence record has carried, in every release and revision. */
const RECORD_MEMBERS = [
  "evidence_id",
  "provider",
  "predicate_type",
  "operation",
  "normalized_result",
] as const;

/**
 * Decide a standalone Evidence record's format before reading its shape. A
 * record declares its revision; an unmarked object is an earlier record only
 * when it has every member records have always carried. Anything else is not
 * a record and is left to the record schema (undefined), so a malformed record
 * reports its schema issues. Throws the unsupported-format refusal for a later
 * or malformed revision.
 */
export const evidenceRecordFormat = (
  input: unknown,
): EvidenceFormatDecision | undefined => {
  if (!isRecord(input) || !Object.hasOwn(input, "evidence_id"))
    return undefined;
  if (
    Object.hasOwn(input, "evidence_format") ||
    RECORD_MEMBERS.every((member) => Object.hasOwn(input, member))
  )
    return decideFormat(input, EVIDENCE_RECORD_FORMAT, "Evidence record");
  return undefined;
};

/**
 * Decide a bundle's format before reading its shape, so an earlier bundle is
 * converted as a whole instead of failing per field. Input without a `records`
 * member is not a bundle (undefined) and is left to the bundle schema,
 * including a standalone Evidence record. Throws the unsupported-format
 * refusal for a later or malformed revision.
 */
export const evidenceBundleFormat = (
  input: unknown,
): EvidenceFormatDecision | undefined =>
  isRecord(input) && Object.hasOwn(input, "records")
    ? decideFormat(input, EVIDENCE_BUNDLE_FORMAT, "Evidence bundle")
    : undefined;
