import { unknownTarget } from "./targetIdentity.js";
import { expect, it } from "vitest";

import { createEvidence, type Evidence } from "./evidence.js";
import {
  createEvidenceBundle,
  safeParseEvidenceBundle,
  type EvidenceBundle,
} from "./evidenceBundle.js";
import {
  EVIDENCE_FORMAT_REVISION,
  LATER_EVIDENCE_FORMAT_GUIDANCE,
} from "./evidenceFormat.js";
import {
  earlierEvidenceRecord,
  PRE_66_NULL_COVERAGE_EVIDENCE,
} from "./evidenceLegacy.fixture.js";
import { readEvidence, readImmutableEvidence } from "./evidenceValidation.js";
import {
  createResidualUnknown,
  recordUnknownInputSchema,
} from "./residualUnknown.js";

const record = createEvidence(
  unknownTarget("not-observed"),
  { id: "fixture", name: "Fixture", version: "1" },
  { operation: "observe", parameters: {}, result: { observed: true } },
);

const PROVIDER = PRE_66_NULL_COVERAGE_EVIDENCE.provider;
const MACHO_SHA256 = "a".repeat(64);
const RAW_SHA256 = "b".repeat(64);

const earlierRecord = earlierEvidenceRecord;

const machoSubject = {
  name: "tool",
  digest: { sha256: MACHO_SHA256 },
  local_path: "/samples/tool",
  format: "mach-o",
  architecture: "arm64",
};
const rawSubject = {
  name: "boot.bin",
  digest: { sha256: RAW_SHA256 },
  local_path: "/samples/boot.bin",
  format: "raw-binary",
  architecture: "arm",
};

/** A 6.x session: an observation, a record derived from it, and an unknown recorded about the derived record. */
const earlierSession = () => {
  const source = earlierRecord({
    subject: machoSubject,
    operation: "list_functions",
    normalized_result: { functions: ["main"] },
  });
  const derived = earlierRecord({
    operation: "summarize_functions",
    confidence: "derived",
    normalized_result: { source_evidence_id: source.evidence_id, count: 1 },
    evidence_links: [source.evidence_id],
  });
  const unknownInput = recordUnknownInputSchema.parse({
    question: "Does main reach the network?",
    severity: "medium",
    domain: "network",
    supporting_evidence_ids: [derived.evidence_id],
  });
  const mutation = earlierRecord({
    provider: {
      id: "rea-unknown-registry",
      name: "REA residual unknown registry",
      version: "1",
    },
    predicate_type: "rea.residual-unknown-mutation",
    operation: "record_unknown",
    parameters: { ...unknownInput },
    normalized_result: { action: "record", question: unknownInput.question },
    confidence: "derived",
    authority: "analyst-inference",
    evidence_links: [derived.evidence_id],
  });
  const unknown = createResidualUnknown(
    unknownInput,
    mutation.evidence_id,
    null,
  );
  return { source, derived, mutation, unknown };
};

const earlierBundle = (
  records: readonly Record<string, unknown>[],
  unknowns: readonly unknown[] = [],
) => ({
  artifacts: [
    {
      digest: { sha256: MACHO_SHA256 },
      format: "mach-o",
      architecture: "arm64",
    },
  ],
  providers: [PROVIDER],
  environments: [],
  scenarios: [],
  captures: [],
  unknowns,
  records,
});

const parsedBundle = (input: unknown): EvidenceBundle => {
  const parsed = safeParseEvidenceBundle(structuredClone(input));
  if (!parsed.ok) throw new Error(parsed.error.message);
  return parsed.value;
};

const importedRecord = (
  bundle: EvidenceBundle,
  originalId: string,
): Evidence => {
  const found = bundle.records.find(
    (candidate) => candidate.imported_from?.evidence_id === originalId,
  );
  if (found === undefined)
    throw new Error(`No record converted from ${originalId}`);
  return found;
};

const conversionNote = (evidence: Evidence): string =>
  evidence.limitations.at(-1) ?? "";

it("writes the current format revision and reads it back", () => {
  const bundle = createEvidenceBundle([record]);
  expect(bundle.evidence_format).toBe(EVIDENCE_FORMAT_REVISION);
  expect(safeParseEvidenceBundle(JSON.parse(JSON.stringify(bundle)))).toEqual({
    ok: true,
    value: bundle,
  });
});

it("converts an unmarked (6.x) bundle, renaming every reference to a converted record", () => {
  const { source, derived, mutation, unknown } = earlierSession();
  const bundle = parsedBundle(
    earlierBundle([source, derived, mutation], [unknown]),
  );

  expect(bundle.evidence_format).toBe(EVIDENCE_FORMAT_REVISION);
  const convertedSource = importedRecord(bundle, source.evidence_id);
  const convertedDerived = importedRecord(bundle, derived.evidence_id);
  const convertedMutation = importedRecord(bundle, mutation.evidence_id);
  for (const [converted, original] of [
    [convertedSource, source],
    [convertedDerived, derived],
    [convertedMutation, mutation],
  ] as const) {
    expect(converted.evidence_format).toBe(EVIDENCE_FORMAT_REVISION);
    expect(converted.imported_from).toEqual({
      evidence_format: null,
      evidence_id: original.evidence_id,
    });
    expect(converted.evidence_id).not.toBe(original.evidence_id);
    expect(conversionNote(converted)).toContain(
      `Converted on read from unmarked (REA 6.x) Evidence; its original Evidence ID was ${original.evidence_id}.`,
    );
  }
  expect(convertedSource.subject).toEqual({
    identity: {
      kind: "file",
      sha256: MACHO_SHA256,
      format: "mach-o",
      architecture: "arm64",
      selection: null,
    },
    name: "tool",
    local_path: "/samples/tool",
  });
  // A missing subject stays an explicit unknown rather than an invented one.
  expect(convertedDerived.subject).toEqual({
    identity: { kind: "unknown", reason: "not-observed" },
    name: null,
    local_path: null,
  });
  expect(conversionNote(convertedDerived)).toContain(
    "named no subject, so its target identity is unknown (not observed)",
  );
  expect(convertedDerived.evidence_links).toEqual([
    convertedSource.evidence_id,
  ]);
  expect(convertedDerived.normalized_result).toEqual({
    source_evidence_id: convertedSource.evidence_id,
    count: 1,
  });
  expect(conversionNote(convertedDerived)).toContain(
    "Its references to records converted with it name their new IDs.",
  );
  expect(convertedMutation.parameters.supporting_evidence_ids).toEqual([
    convertedDerived.evidence_id,
  ]);
  expect(bundle.unknowns).toEqual([
    expect.objectContaining({
      unknown_id: unknown.unknown_id,
      supporting_evidence_ids: [convertedDerived.evidence_id],
      mutation_evidence_ids: [convertedMutation.evidence_id],
    }),
  ]);
  expect(bundle.artifacts).toEqual([
    {
      digest: { sha256: MACHO_SHA256 },
      format: "mach-o",
      architecture: "arm64",
    },
  ]);

  // The converted bundle is current Evidence: it round-trips unchanged and
  // converting the same records in another order yields the same IDs.
  expect(parsedBundle(JSON.parse(JSON.stringify(bundle)))).toEqual(bundle);
  expect(
    parsedBundle(earlierBundle([mutation, derived, source], [unknown])),
  ).toEqual(bundle);
});

it("converts a format-1 bundle and names what the earlier subject did not record", () => {
  const raw = earlierRecord({
    subject: rawSubject,
    operation: "disassemble",
  });
  const bundle = parsedBundle({
    ...earlierBundle([raw]),
    evidence_format: 1,
  });

  const converted = importedRecord(bundle, raw.evidence_id);
  expect(converted.imported_from).toEqual({
    evidence_format: 1,
    evidence_id: raw.evidence_id,
  });
  expect(converted.subject.identity).toEqual({
    kind: "file",
    sha256: RAW_SHA256,
    format: "raw-binary",
    architecture: "arm",
    selection: null,
  });
  expect(conversionNote(converted)).toContain(
    "Converted on read from format 1 Evidence",
  );
  expect(conversionNote(converted)).toContain(
    "did not record what this raw-binary observation selected inside the file",
  );
});

it("converts a standalone format-1 record and keeps links it cannot rename", () => {
  const missing = `ev_${"c".repeat(64)}`;
  const earlier = {
    ...earlierRecord({ subject: machoSubject, evidence_links: [missing] }),
    evidence_format: 1,
  };
  const input = structuredClone(earlier);

  const read = readImmutableEvidence(input);

  if (!read.ok) throw read.error;
  expect(read.value.imported_from).toEqual({
    evidence_format: 1,
    evidence_id: earlier.evidence_id,
  });
  expect(read.value.evidence_links).toEqual([missing]);
  expect(conversionNote(read.value)).toContain(
    `Its links to ${missing} keep their earlier-format IDs`,
  );
  expect(input).toEqual(earlier);
  // The converted record is current Evidence with its own stable ID.
  expect(readEvidence(JSON.parse(JSON.stringify(read.value)))).toEqual({
    ok: true,
    value: read.value,
  });
});

it("verifies a 6.5.0 record under the pre-6.6 commitment it was written with", () => {
  const read = readEvidence(structuredClone(PRE_66_NULL_COVERAGE_EVIDENCE));

  if (!read.ok) throw read.error;
  expect(read.value.imported_from).toEqual({
    evidence_format: null,
    evidence_id: PRE_66_NULL_COVERAGE_EVIDENCE.evidence_id,
  });
  expect(read.value.relationship_coverage).toBeNull();
});

it("refuses an earlier record whose ID does not match its content", () => {
  const { source } = earlierSession();
  const tampered = { ...source, normalized_result: { functions: ["other"] } };

  expect(readEvidence(tampered, { side: "left" })).toMatchObject({
    ok: false,
    error: {
      _tag: "EvidenceIntegrityError",
      side: "left",
      issuePath: ["evidence_id"],
    },
  });
  expect(safeParseEvidenceBundle(earlierBundle([tampered]))).toMatchObject({
    ok: false,
    error: { kind: "invalid-bundle" },
  });
});

it("refuses an unmarked bundle that lacks a section every earlier bundle carried", () => {
  const { source } = earlierSession();
  const { captures: _captures, ...withoutCaptures } = earlierBundle([source]);

  expect(safeParseEvidenceBundle(withoutCaptures)).toMatchObject({
    ok: false,
    error: { kind: "invalid-bundle" },
  });
  expect(safeParseEvidenceBundle({ records: [] })).toMatchObject({
    ok: false,
    error: { kind: "invalid-bundle" },
  });
});

it.each([
  [
    "a later revision",
    EVIDENCE_FORMAT_REVISION + 1,
    "declares format 3, written by a later REA release",
  ],
  [
    "a malformed revision",
    "1",
    'declares evidence_format "1", which is not a format revision',
  ],
])("refuses a bundle in %s once", (_name, format, reason) => {
  const parsed = safeParseEvidenceBundle({
    ...createEvidenceBundle([record]),
    evidence_format: format,
  });
  if (parsed.ok) throw new Error("Expected the format to be refused");
  expect(parsed.error.kind).toBe("unsupported-format");
  expect(parsed.error.message).toContain(reason);
  expect(parsed.error.message).toContain(LATER_EVIDENCE_FORMAT_GUIDANCE);
  expect(parsed.error.cause).toMatchObject({
    failure: {
      kind: "unsupported",
      format: "evidence-bundle",
      field: "evidence_format",
      undecodedContent: true,
    },
  });
});

it("refuses a record in a later revision, alone or in a bundle", () => {
  const unsupported = {
    kind: "unsupported",
    format: "evidence-record",
    field: "evidence_format",
    undecodedContent: true,
  };
  const later = { ...record, evidence_format: EVIDENCE_FORMAT_REVISION + 1 };
  expect(readImmutableEvidence(structuredClone(later))).toMatchObject({
    ok: false,
    error: {
      _tag: "EvidenceIntegrityError",
      userMessage: expect.stringContaining(LATER_EVIDENCE_FORMAT_GUIDANCE),
      cause: { failure: unsupported },
    },
  });
  expect(
    safeParseEvidenceBundle({
      ...createEvidenceBundle([record]),
      records: [later],
    }),
  ).toMatchObject({
    ok: false,
    error: { kind: "unsupported-format", cause: { failure: unsupported } },
  });
  // Input that names an ID but not every record member is not a record.
  expect(
    readEvidence({ evidence_id: record.evidence_id }, { side: "left" }),
  ).toMatchObject({
    ok: false,
    error: {
      _tag: "EvidenceIntegrityError",
      side: "left",
      issuePath: ["evidence_format"],
    },
  });
});
