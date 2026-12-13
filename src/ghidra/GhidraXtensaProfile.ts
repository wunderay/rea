import type {
  BinaryTarget,
  XtensaAbiDeclaration,
  XtensaLiteralDeclaration,
} from "../domain/binaryTargetTypes.js";

/** Ends every warning, so agents know what the image was verified against and how Ghidra decodes it anyway. */
const OPENED_ANYWAY =
  "REA opens the image anyway, and Ghidra decodes every L32R literal as PC-relative under the windowed or call0 ABI. Results are verified only for images whose .xtensa.info declares PC-relative literals (USE_ABSOLUTE_LITERALS=0) and the windowed (ABI=0) or call0 (ABI=1) ABI; check literal values and calls against the disassembly.";

const warning = (reason: string): string => `${reason} ${OPENED_ANYWAY}`;

const NO_SECTION =
  "This Xtensa ELF has no .xtensa.info section, so it does not declare its literal addressing or ABI. GNU as writes this section and GNU ld keeps it in the linked file; another toolchain or a later edit can leave it out. REA does not assume PC-relative literals without it.";

/**
 * Ghidra's `xtensaMain.sinc` computes every L32R address from the
 * instruction's own address (`srel_oex_sh2`) and never reads `LITBASE`.
 */
const literalsWarning = (
  literals: XtensaLiteralDeclaration | undefined,
): string | null => {
  if (literals === undefined)
    return warning(
      "REA did not inspect this Xtensa ELF's .xtensa.info declarations, so its literal addressing is unknown.",
    );
  switch (literals.status) {
    case "declared":
      return literals.literals === "pc-relative"
        ? null
        : warning(
            "This Xtensa ELF declares USE_ABSOLUTE_LITERALS=1 in .xtensa.info: it was built to load L32R literals relative to the LITBASE register. Ghidra's Xtensa language computes every L32R address from the instruction's own address and never reads LITBASE (checked in Ghidra 12.2), so those literal values and the references derived from them would be wrong.",
          );
    case "unrecognized":
      return warning(
        `This Xtensa ELF declares USE_ABSOLUTE_LITERALS=${literals.value} in .xtensa.info. REA recognizes only 0 and 1, so it cannot tell how the L32R literals are addressed.`,
      );
    case "absent":
      return warning(NO_SECTION);
    case "unavailable":
      return warning(
        `REA could not read this Xtensa ELF's .xtensa.info declarations: ${literals.reason} Its literal addressing remains unknown.`,
      );
  }
};

const abiWarning = (abi: XtensaAbiDeclaration | undefined): string | null => {
  if (abi === undefined)
    return warning(
      "REA did not inspect this Xtensa ELF's .xtensa.info declarations, so its ABI is unknown.",
    );
  switch (abi.status) {
    case "declared":
      return null;
    case "unrecognized":
      return warning(
        `This Xtensa ELF declares ABI=${abi.value} in .xtensa.info. REA recognizes only 0 (windowed) and 1 (call0), so it cannot tell which calling convention the code uses.`,
      );
    case "absent":
      return warning(NO_SECTION);
    case "unavailable":
      return warning(
        `REA could not read this Xtensa ELF's .xtensa.info declarations: ${abi.reason} Its ABI remains unknown.`,
      );
  }
};

/**
 * Ghidra's generic Xtensa language decodes what PC-relative L32R literals
 * under either ABI declare; other or missing declarations open with a
 * warning. Ghidra's default Xtensa prototype lists a8-a11, not a12-a15, as
 * preserved across a call; the call0 ABI preserves a12-a15 and not a8-a11.
 */
export const ghidraXtensaLimitations = (
  target: BinaryTarget,
): readonly string[] => {
  if (target.kind !== "executable" || target.architecture !== "xtensa")
    return [];
  const declarations = [
    literalsWarning(target.xtensa.literals),
    abiWarning(target.xtensa.abi),
  ].filter((reason): reason is string => reason !== null);
  return [
    // Both declarations come from one section; report a shared cause once.
    ...new Set(declarations),
    ...(target.xtensa.abi?.status === "declared" &&
    target.xtensa.abi.abi === "call0"
      ? [
          "Call0 ABI (ABI=1 in .xtensa.info): instructions decode the same as in windowed code, but Ghidra's default Xtensa calling convention does not match call0. It assumes that a8-a11 keep their values across a call, which call0 does not guarantee, and it does not assume that a12-a15 keep theirs, which call0 does guarantee. REA has not verified data flow across calls in call0 code; check values that cross a call against the disassembly.",
        ]
      : []),
  ];
};
