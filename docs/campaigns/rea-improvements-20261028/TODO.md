# REA improvement campaign work

Execute against the companion SPEC.md. Quest IDs below are planning references, not pre-existing Ledger quests. Use normal Guild Questwright admission and dependency checks. A worker may split a quest into smaller logical changes with the same acceptance boundary; never hand-wave unresolved profile/lifecycle/real-provider gates into completion.

## Dependency map and effort

| Quest | Outcome | Depends on | Focused hours | Local resource class |
| --- | --- | --- | ---: | --- |
| REA-01 | Exact baseline, boundary decisions and fixture plan | Admission | 2–3 | Light source/contract inspection |
| REA-02 | Existing preparation/progress controls become understandable | REA-01 | 3–5 | Light TypeScript/docs tests |
| REA-03 | Shared typed observation-basis contract | REA-01 | 3–4 | Light domain/contract tests |
| REA-04 | Byte discovery through real CLI/MCP with retained Evidence | REA-03 | 6–9 | Moderate bounded fixture tests |
| REA-05 | Focused profile admission, identity and refusal boundaries | REA-01, REA-03 | 5–8 | Moderate schema/profile tests |
| REA-06 | Bounded Ghidra preparation and authenticated attestation | REA-05 | 8–14 | Heavy single Ghidra execution lane |
| REA-07 | Proof projection, real-provider/lifecycle and focused measurements | REA-02, REA-04, REA-06 | 5–10 | Heavy single real-provider lane |
| REA-08 | Independent final review, correction and delivery | REA-07 | 4–7 | Light review; affected checks only |

Total 36–60 hours. After REA-01, REA-02 and REA-03 are independent. After REA-03, REA-04 and REA-05 are independent but must coordinate shared contract files. Tests/fixtures/review preparation within REA-06 may be split where file ownership and exact contracts permit. One local Adventurer means local execution remains serial; parallel planning/read-only review may use other authorized lanes without pretending to create additional local Adventurer capacity.

## REA-01 — Bind the execution baseline and implementation decisions

- [ ] Record configured writable repository, selected full SHA, clean isolated candidate, pinned Node/npm, available real Ghidra/JDK versions, and exact review/delivery route. Preserve unrelated changes and existing account/dispatch restrictions.
- [ ] Inspect the current canonical contracts, session/health owners, profile/snapshot identity, artifact byte readers, and nearest string/disassembly tools. Confirm that the source still has existing startup heartbeat/MCP progress. Record demonstrated gaps, not hypothetical replacements.
- [ ] Resolve the smallest public byte-search and basis fields with strict schemas; identify existing canonical owners and planned consumers. Decide explicit selected-range validation and analyzer/external-project conflict behavior before engine implementation.
- [ ] Inventory source-owned PE fixtures or add a minimal fixture source plan; no proprietary MuMu copies. Record which executor can actually run the real Windows/Ghidra gate. Unavailable execution must remain a blocker for that gate.

Acceptance: candidate-bound short design/ownership map, reusable fixture/test plan, explicit unknowns, and independent implementable scopes for REA-02 through REA-06. No target execution, scope expansion, or official integration assumption.

## REA-02 — Clarify existing preparation and progress behavior

- [ ] Project actual owner facts through existing open/session/provider health surfaces, distinguishing bound, preparing, ready, failure, and retained cleanup without starting the provider for status.
- [ ] Confirm CLI reporter plumbing and negotiated MCP notification behavior; repair demonstrated delivery gaps while preserving JSON stdout and current shared startup/cancellation ownership.
- [ ] Document existing controls and phase-specific limits. Expose only REA-observed phases; unknown analyzer/import phase remains unknown. Keep current heartbeat instead of introducing a competing progress mechanism.
- [ ] Run focused status/progress/adapter tests and documentation checks. Verify notification failure cannot change outcome/deadline/ownership and clients without tokens receive the documented behavior.

Acceptance: source-backed, observable preparation semantics; no duplicate timers/state machine, fabricated engine progress, or undocumented default changes.

## REA-03 — Add typed basis at the producing boundary

- [ ] Implement the smallest domain/result facet contract for byte/static/provider/interpretation/runtime basis, separate execution observation, and supporting record references.
- [ ] Preserve existing Evidence identity, confidence/authority/profile semantics and historical imports. Missing labels stay not recorded. Update canonical schema generation owners rather than editing ignored output artifacts.
- [ ] Add meaningful contract/round-trip/projection tests that distinguish provider pseudocode from artifact bytes and actual runtime events. Validate converted public JSON Schemas against their advertised dialect.

Acceptance: one parsed owner, compatible historical Evidence, documented basis semantics, and a stable typed contract for REA-04/05 without global rewriting.

## REA-04 — Deliver byte-backed literal search without engine startup

- [ ] Implement literal ASCII/UTF-16LE discovery over an admitted artifact using existing identity/resource/snapshot machinery; include optional explicit file interval and stable paging/scan coverage.
- [ ] Surface through shared application service and canonical CLI/MCP contracts, with retained Evidence carrying exact byte locations, encoding, extent, digest, and limitations. Keep Ghidra `search_strings` behavior intact.
- [ ] Verify chunk/page boundaries, UTF-16 alignment, overlapping matches, malformed/unsupported inputs, changed-file identity, cancellation, bounded retained output, and no invented address/xref mapping.
- [ ] Exercise actual CLI/MCP workflows against source-owned byte fixtures; a deep-provider launch spy must remain unused. Prove the tests catch an intentionally incorrect offset/boundary result, then restore correct production behavior.

Acceptance: useful exact literal discovery with normal Evidence and truthful coverage; no Ghidra launch, regex scope expansion, or arbitrary silent first-N clipping.

## REA-05 — Admit immutable focused profiles safely

- [ ] Extend existing open/one-shot contracts with opt-in Windows x64 PE selected entries/ranges and explicit basis. Omission preserves current default analysis.
- [ ] Reject unsupported provider/format/architecture, ambiguous or non-executable ranges, invalid entry/boundary relationships, conflicting/overlapping seeds, existing-project conflicts, and unresolved analyzer override conflicts before expensive startup.
- [ ] Commit canonical selection, boundary/source authority, result-affecting seeds, loader/language/compiler and algorithm revision into the analysis profile/snapshot key. Close/reopen is required for a changed selection.
- [ ] Add default-compatibility, converted-schema and cache-negative tests proving full/selected/different-selection or unattested old producers cannot be replayed interchangeably.

Acceptance: one immutable profile owner, lossless caller choices, clear failure reasons and no hidden range expansion/fallback. Engine behavior is still NOT_PROVEN until REA-06/07.

## REA-06 — Implement bounded preparation and handshake attestation

- [ ] Add the minimal dedicated preparation script using the existing launcher/bridge owners and supported fresh-import/no-global-analysis invocation. Prepare only admitted instructions/functions in the owned ephemeral Program; preserve target bytes and original databases.
- [ ] Report each admitted range outcome and global-auto-analysis-not-run through the normal authenticated handshake parser. Reject missing/mismatched attestation and required preparation failure.
- [ ] Make supported read capabilities and coverage profile-aware. Outside-selection and whole-program requests cannot silently broaden the profile; unresolved calls/types/EH/relationships remain explicit.
- [ ] Reuse startup attempt, request queue, process supervision, identity and cleanup owners. Extend applicable startup/handshake/rollback tests, including last-waiter cancellation and retained cleanup blockers; no detached worker/PID killer.
- [ ] Run a bounded real Ghidra fixture smoke test when the configured Windows lane is available. Keep all heavy provider execution serial and retain owned cleanup receipts; never kill processes by image name.

Acceptance: selected-range static results with authenticated exact-profile/coverage facts and no global analysis. Stub protocol tests alone are insufficient. Real-provider availability is a gate, not permission for fallback execution.

## REA-07 — Verify the complete workflow and its limits

- [ ] Validate summary/full/view/export/import basis and coverage for byte and pseudocode results, preserving raw names/display aliases separately and historical unknowns. Ensure empty selected xrefs cannot become no-use claims.
- [ ] Run the real Windows/Ghidra source-owned PE cases and negative controls in SPEC.md, retaining exact candidate/tool/fixture digests and command outcomes. Show unchanged input identity and separate process exit/output closure/resource cleanup.
- [ ] Complete affected cancellation/shared-waiter/final-cleanup/cleanup-retry coverage using existing owners. Do not repeat unrelated broad suites after focused gates pass without a concrete reason.
- [ ] Measure representative equivalent completed analyst tasks for byte discovery and selected versus default preparation, with cold/warm labels, coverage differences and measured/unmeasured costs. Do not promise a speedup if none was established.
- [ ] Run relevant focused tests, build, fast checks and docs checks; run test discovery after new tests. Retain full evidence outside published source when it contains local paths/provider project data.

Acceptance: same-candidate evidence proves the advertised core, or names a precise remaining blocker. No claim of general complete native reconstruction, all-architecture support, current-main reproduction of the old timeout, or universal performance improvement.

## REA-08 — Independent review and truthful delivery

- [ ] Assign a reviewer independent of implementation to inspect the final candidate, boundary contracts, range/cache negative controls, real-provider records and retained cleanup behavior. Request actionable verdicts against SPEC.md.
- [ ] Resolve findings at the producing ownership boundary and rerun only affected checks on the revised exact SHA. Maintain a clear table of PROVEN, DISPROVEN and NOT_PROVEN claims.
- [ ] Prepare concise delivery notes/PR if authorized by the configured route, with concrete behavior, validation, measured limitations and a human owner field. Leave human readiness declarations unchecked; do not infer upstream review/merge authority.
- [ ] Retain reusable source fixtures and useful evidence, remove exact owned scratch after confirming no active owner, and report cleanup blocked by retained live resources. Do not delete installed REA tools, unrelated runtime data or another task's work.

Acceptance: independent review verdict, exact candidate and checks, bounded remaining limitations, reviewable delivery and truthful integration state. Mark the campaign complete only when all required core gates pass; otherwise preserve its specific blocked gate and allow other independent prioritized work.
