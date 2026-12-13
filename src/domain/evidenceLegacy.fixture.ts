import { digestCanonicalValue } from "./canonicalDigest.js";
import type { Evidence } from "./evidence.js";

/** ASCII golden of a rea-agents-6.5.0 Evidence record, which predates format
 * revisions and whose ID omits its null `relationship_coverage`: readers
 * verify it under that commitment and convert it. This is a schema fixture,
 * not a claim of a released-provider run.
 */
export const PRE_66_NULL_COVERAGE_EVIDENCE = {
  evidence_id:
    "ev_4efa1f7816d7017ce464ad524ccdb987d37b163b248d1ffbb14e8f0179a8f4d3",
  subject: null,
  provider: {
    id: "historical-fixture",
    name: "Historical fixture",
    version: "1",
  },
  analysis_profile: null,
  predicate_type: "rea.analysis",
  operation: "inspect",
  parameters: {},
  raw_result: null,
  normalized_result: {
    observed: true,
  },
  confidence: "observed",
  authority: "shipped-artifact",
  environment: null,
  limitations: [],
  relationship_coverage: null,
  locations: [],
  evidence_links: [],
} as const;

/** The subject an earlier (REA 6.x and format 1) record named for a local file. */
export interface EarlierEvidenceSubject {
  readonly name: string;
  readonly digest: { readonly sha256: string };
  readonly local_path: string;
  readonly format: string;
  readonly architecture: string | null;
}

/** Members an earlier ID committed to; display and caller paths are outside it. */
const EARLIER_COMMITTED_MEMBERS = [
  "provider",
  "analysis_profile",
  "predicate_type",
  "operation",
  "parameters",
  "raw_result",
  "normalized_result",
  "confidence",
  "authority",
  "environment",
  "limitations",
  "relationship_coverage",
  "locations",
  "evidence_links",
] as const;

/**
 * An earlier (REA 6.6 to 6.9, and format 1) record with its original ID: the
 * ID commits to the subject's digest, format and architecture, as
 * rea-agents-6.9.0 computed it. Members default to a minimal observation.
 */
export const earlierEvidenceRecord = (
  fields: Record<string, unknown>,
): Record<string, unknown> & { readonly evidence_id: string } => {
  const content: Record<string, unknown> = {
    subject: null,
    provider: PRE_66_NULL_COVERAGE_EVIDENCE.provider,
    analysis_profile: null,
    predicate_type: "rea.analysis",
    operation: "inspect",
    parameters: {},
    raw_result: null,
    normalized_result: { observed: true },
    confidence: "observed",
    authority: "shipped-artifact",
    environment: null,
    limitations: [],
    relationship_coverage: null,
    locations: [],
    evidence_links: [],
    ...fields,
  };
  const subject = content.subject as EarlierEvidenceSubject | null;
  const committed = Object.fromEntries(
    EARLIER_COMMITTED_MEMBERS.map((key) => [key, content[key]]),
  );
  const evidenceId = `ev_${digestCanonicalValue(
    {
      ...committed,
      subject:
        subject === null
          ? null
          : {
              digest: subject.digest,
              format: subject.format,
              architecture: subject.architecture,
            },
    },
    "Evidence",
  )}`;
  return { evidence_id: evidenceId, ...content };
};

/**
 * Write a current record as REA 6.x wrote the same observation: a file
 * subject as its digest, format and architecture, any other subject as null,
 * and no format marker.
 */
export const asEarlierEvidenceRecord = (
  evidence: Evidence,
): Record<string, unknown> & { readonly evidence_id: string } => {
  const {
    evidence_id: _id,
    evidence_format: _format,
    subject,
    ...members
  } = evidence;
  const identity = subject.identity;
  return earlierEvidenceRecord({
    ...members,
    subject:
      identity.kind === "file" && subject.name !== null
        ? {
            name: subject.name,
            digest: { sha256: identity.sha256 },
            local_path: subject.local_path,
            format: identity.format,
            architecture: identity.architecture,
          }
        : null,
  });
};
