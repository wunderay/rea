# REA: bounded native discovery with honest preparation and proof

Campaign input prepared 2026-10-28 for executable Guild admission. This file is a specification, not an execution receipt, test result, upstream scope approval, or claim that a campaign has started.

## Outcome

An analyst can discover literal ASCII/UTF-16LE bytes without starting Ghidra, understand whether an admitted binary is merely bound or actually prepared, and explicitly request static preparation of selected Windows x64 PE function ranges. Results retain artifact identity, representation, analyzed coverage, and the distinction between static output and observed execution. Existing default analysis behavior remains compatible.

The motivating MuMu investigation used installed REA 6.7.0. This specification was checked against source reporting 6.8.0, with design baseline `40b9c03f996270e944ff07cafb63be15ce903708`. Admission must independently bind the actual selected source SHA and writable execution repository. The old MuMu failure is not a reproduced current-main regression.

## Authority and repository boundary

The user authorized creating and starting an improvement campaign on 2026-10-28. Work is ordinary static analysis tooling and its owned ephemeral analysis database. It does not authorize running target binaries, injecting instrumentation, modifying target bytes, changing entitlements, defeating protection, changing security settings, or installing unrelated runtimes. Existing REA `AGENTS.md`, `CONTRIBUTING.md`, and `docs/tool-design.md` govern implementation and integration.

Use an authorized writable fork or other configured repository; the upstream `morluto/rea` checkout being readable is not push authority. Bind each quest and review to a candidate SHA. Keep campaign operational records outside the REA source repository unless an explicitly authorized admission mechanism requires tracked campaign documents. Do not publish MuMu executables, APKs, provider projects, raw personal captures, installed tools, or local investigation artifacts. Self-owned source fixtures and small synthetic byte fixtures are permitted.

Leave human PR readiness declarations unchecked. Deliver a reviewable candidate and truthful validation report; do not infer human ownership, maintainer acceptance, merge permission, or official distribution approval from automated checks. Any newly discovered material capability/side-effect question is a recorded integration hold, while independent in-scope increments may continue.

## Required capabilities

### 1. Preparation visibility using existing owners

Expose binding, preparation/readiness, failure, and retained cleanup as separate facts through current session/provider-health projections. Querying status must not launch an engine. Clarify startup and per-function deadlines, existing analyzer exclusions, seeds, existing-project reuse, and narrower static alternatives. Do not create a second startup state machine.

REA 6.8.0 already includes a ten-second Ghidra startup heartbeat and negotiated MCP progress notifications. Verify their actual CLI/MCP delivery, then correct only demonstrated gaps in routing, projection, and documentation. Use phases REA truly observes (admission/launch/handshake/cleanup); import versus individual analyzer work may remain unknown. Preserve JSON stdout, caller deadlines, existing cancellation and cleanup ownership. Progress failure cannot change operation truth or release resources. No fabricated percentages, ETA, or analyzer phase names.

### 2. Byte-backed literal discovery

Add a distinct provider-neutral primitive, provisionally `search_artifact_strings`, rather than changing `search_strings`, whose current semantics are Ghidra-defined string Data. Support literal pattern selection, explicit ASCII/UTF-16LE encodings, optional file-offset interval, and existing detail/paging conventions. The final naming/schema decision belongs to the canonical contract owner after inspecting adjacent tools.

Return exact file offsets, encoding, original matched bytes or their lossless representation, match extent, artifact digest, scanned ranges, and page/overall coverage. Reads use existing regular-file identity/snapshot/admission machinery. Chunk boundaries, UTF-16 alignment, malformed input, overlapping hits, changed artifacts, cancellation, and bounded allocation have defined behavior. Do not invent loaded addresses or xrefs. Any format mapping uses the existing mapping owner and preserves ambiguity. No regex, external provider, generic job framework, or automatic fallback is required.

### 3. Typed observation basis

At result/facet owners introduce a small typed basis for the new byte search and native pseudocode projections, distinguishing artifact bytes, decoded static instructions, provider-analysis output, analyst interpretation, and runtime events. Keep execution observation separate. Reuse and preserve current Evidence confidence/authority/provider/profile/location/limitations/link semantics and IDs.

An observed pseudocode response is provider output with inferred semantics; it is not original source or proof of execution. Missing historical labels remain not recorded. Compact summaries, full records, views, and export/import retain critical basis/coverage/non-execution facts. Do not rewrite old Evidence, globally relabel every record, or infer proof from tool names. Preserve raw producer names and display aliases as separate source facts when they disagree.

### 4. Explicit selected-range Ghidra preparation

Add an opt-in selection to existing open/one-shot analysis contracts. Omission preserves current behavior. First support only native Windows x64 PE with capability discovery; unsupported target/provider combinations fail before expensive startup. Caller supplies selected entries and exact immutable address ranges, with authenticated source Evidence or explicitly lower-authority caller-declared basis. Validate executable mapped ranges, entry/range relationships, overlaps/conflicts, and checked instruction boundaries without pretending that unwind records establish complete logical functions.

The preparation profile commits canonical ranges, source/boundary basis, relevant source digests, loader/language/compiler choices, seed semantics, and algorithm revision. Different selections, full analysis, and reused external projects must not share incompatible cached results. Existing-project selection conflicts with a fresh focused selection. Analyzer overrides must be explicitly rejected or resolved by one documented rule; never silently ignored. No automatic callee traversal, range expansion, profile mutation, or escalation to full analysis.

Use fresh immutable import with global auto-analysis disabled, owned ephemeral database preparation, a bounded script for admitted ranges, and the existing authenticated bridge. The private analysis Program may acquire selected instructions/functions; target bytes and original databases remain unchanged. Verify the correct supported Ghidra flags/order rather than copying a speculative invocation. The handshake attests the exact profile, `global_auto_analysis: not-run`, and per-range created/existing/failed outcomes. Required preparation failure must not become successful pseudocode for an unprepared range.

Read tools retain exact partial coverage, including incomplete types/EH/indirect calls/references. A request outside the selection must fail or return explicit unsupported/partial facts without broadening the analysis. Whole-program workflows must be unavailable or honestly partial. Empty focused xrefs are not proof of no runtime use. Existing decompiler deadlines remain applicable.

## Excluded follow-on work

Do not add a generic external-decompiler importer, asynchronous job subsystem, target execution/injection/mutation interface, automatic PE unwind/function recovery, or Ghidra engine analyzer listener in this campaign. The latter two remain separately scoped follow-ons: explicit caller ranges and REA-owned preparation phases suffice for the complete core outcome. Do not add automatic fallback providers or modify unrelated supported formats.

## Verification and acceptance

Every quest reports the exact candidate SHA, executed commands/exit codes, retained evidence paths, and material NOT_PROVEN claims. Code simulation cannot establish real Ghidra behavior. An independent reviewer must examine the final diff and the same candidate used for verification; further source changes invalidate affected checks until rerun.

Required verification:

- Real CLI and MCP contracts: defaults unchanged; requested fields round-trip; SDK-converted schemas validate against the advertised dialect; stdout remains machine-readable; negotiated progress behaves as documented without a token.
- Byte discovery: fixture bytes prove exact offsets/encodings/match and scan coverage, including page/chunk boundaries and cancellation/identity changes; a launch spy proves no deep provider is acquired. Assertions must detect a deliberately incorrect boundary/offset producer.
- Proof projection: new labels survive compact/full/view/export/import paths; historical records stay readable with unknown labels; runtime observations retain independent identity and scope.
- Profile/contract negatives: unsupported targets, conflicting inputs, invalid ranges, different selections, old/unattested bridge responses, incompatible snapshots, and out-of-selection reads cannot silently enter another analysis mode.
- Real Ghidra on Windows using source-owned PE fixtures: establish exact admitted profile, absence of global auto-analysis, selected-range outcomes, useful local instructions/pseudocode, explicit unresolved relationships, unchanged artifact digest, and owned cleanup. Include direct and unresolved calls, shared-tail/exception-fragment uncertainty, and unselected code. Fake bridge tests alone do not satisfy this gate.
- Existing lifecycle owners: cancellation before launch/during preparation/at handshake/during final cleanup; shared waiters with one leaving and the last leaving; queued versus active cancellation; late events; cleanup failure/retry; distinct process exit/output closure/resource release. Extend relevant current suites rather than duplicating their entire matrix.
- Performance is a targeted experiment for the new paths, not a universal speed claim. Compare completed equivalent analyst tasks with coverage differences stated. Record cold/warm elapsed, process-family CPU, sampled peak family memory, request/catalog/result context and cleanup cost where measurable; label unavailable costs. A byte search and whole-program overview are not equivalent workloads.

Use pinned Node 24.22.1 and npm 11.16.0 unless the admitted candidate changes these source declarations. Use `npm ci` only when dependency admission requires it; then relevant `npm run test:local -- <paths>` / `npm run test:focused -- <paths>`, `npm run build:cached`, `npm run check:fast`, `npm run docs:check`, and `npm run verify:test-discovery` after adding/moving tests. Real Ghidra harness selection must be verified against current scripts. Broad `check:pr` is optional unless a concrete affected boundary warrants it. Coordinate expensive checks, give the immediate quest available local resources, and do not run Ghidra concurrently with another heavy native build on a memory-constrained host.

## Completion and resource policy

The core campaign is complete when the four required capabilities pass their gates, their public behavior is documented, the candidate has independent review, and delivery records distinguish implemented/verified, integration holds, and unverified scope. A documentation-only increment is useful but does not complete byte discovery or selected preparation. An unavailable real Windows/Ghidra executor blocks the selected-profile acceptance, not the independent documentation/byte work.

Use one local Adventurer as requested. Expose independent ready work through the DAG, and use only configured/authorized alternate execution or review lanes. Prefer this campaign only if its remaining verified effort is shortest. Admit other-campaign work only when no independent ready/decomposable quest in the prioritized campaign can use the available lane. Hold unrelated campaigns and account restrictions as configured. Retain reusable root-cause fixes for real Guild infrastructure failures; never weaken gates to declare success.

Conservative total: **36–60 focused Adventurer-hours**, including implementation, relevant tests, real-provider verification, independent review, and one correction pass; excludes unavailable-host provisioning, maintainer/human waiting, and optional follow-ons. The initial documentation and byte-search increments provide useful results before the highest-risk native step. Estimate is a planning judgment, not measured throughput or elapsed-time promise.
