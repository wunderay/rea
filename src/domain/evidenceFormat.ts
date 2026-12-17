import { z } from "zod";

import { isRecord } from "../kernel/isRecord.js";
import { ParseFailureError, unsupportedInput } from "./parseFailure.js";

export const EVIDENCE_FORMAT_REVISION = 2;

export type EarlierEvidenceFormat = 1 | null;

export const RECREATE_EVIDENCE_GUIDANCE =
  "Recreate observations with the current REA release.";

/** Recovery for Evidence declaring a revision this release does not read. */
export const LATER_EVIDENCE_FORMAT_GUIDANCE =
  "Read it with the REA release that wrote it or a later one, or recreate the observations with this release.";

export const evidenceFormatSchema = z.literal(EVIDENCE_FORMAT_REVISION, {
  error: `evidence_format must be ${String(EVIDENCE_FORMAT_REVISION)}. Evidence bundle and record readers convert format 1 and unmarked Evidence; a copy nested in another document is not converted.`,
});

const EVIDENCE_BUNDLE_FORMAT = "evidence-bundle";
const EVIDENCE_RECORD_FORMAT = "evidence-record";

export type UnsupportedEvidenceFormat = ParseFailureError<"unsupported">;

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

const RECORD_MEMBERS = [
  "evidence_id",
  "provider",
  "predicate_type",
  "operation",
  "normalized_result",
] as const;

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

export const evidenceBundleFormat = (
  input: unknown,
): EvidenceFormatDecision | undefined =>
  isRecord(input) && Object.hasOwn(input, "records")
    ? decideFormat(input, EVIDENCE_BUNDLE_FORMAT, "Evidence bundle")
    : undefined;
