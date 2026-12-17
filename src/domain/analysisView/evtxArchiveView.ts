import { viewParentIdentity } from "./viewParentIdentity.js";
import { z } from "zod";
import { evtxArchiveSchema } from "../evtxArchive/evtxArchive.js";
import { ok } from "../result.js";
import { artifactSummaryViewFields } from "./analysisViewBase.js";
import { boundedViewLimitations } from "./analysisViewCoverage.js";
import { createSummaryReportProjector } from "./analysisViewParent.js";
import {
  completeDelivery,
  summaryDelivery,
  summaryViewSchema,
} from "./analysisViewShape.js";

export const evtxArchiveCompleteDeliveryShape = completeDelivery();
export const evtxArchiveSummaryDeliveryShape =
  summaryDelivery(summaryViewSchema);

export const evtxArchiveSummarySchema = evtxArchiveSchema.pick({
  artifact: true,
  file_version: true,
  page: true,
  summary: true,
  source_coverage: true,
});
export const storedEvtxArchiveSchema = z.preprocess((value) => {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    "page" in value
  )
    return value;
  const record = value as Record<string, unknown>;
  const returned = Array.isArray(record.events) ? record.events.length : 0;
  const summary = record.summary as { events?: unknown } | undefined;
  const total = typeof summary?.events === "number" ? summary.events : returned;
  return {
    ...record,
    page: {
      offset: 0,
      limit: Math.max(returned, 1),
      returned,
      total,
      next_offset: null,
    },
  };
}, evtxArchiveSchema);

export const projectEvtxArchiveView = createSummaryReportProjector(
  storedEvtxArchiveSchema,
  "EvtxArchive Evidence supports the summary view; retrieve the parent Evidence for the complete inventory.",
  (parent, view, report) =>
    ok({
      ...viewParentIdentity(parent, "inspect_evtx_archive"),
      ...artifactSummaryViewFields(view, {
        artifact: report.artifact,
        file_version: report.file_version,
        page: report.page,
        summary: report.summary,
        source_coverage: report.source_coverage,
      }),
      limitations: boundedViewLimitations(parent, report.limitations),
      unknowns: ["Event templates and binary payloads are not decoded."],
    }),
);
