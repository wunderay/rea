import { expect, it } from "vitest";
import { enhancedInputSchemas } from "./enhancedInputs.js";
import { examplesFor } from "./toolContractHelpers.js";

it("admits empty batch_decompile address lists and selector strings", () => {
  expect(enhancedInputSchemas.batch_decompile.safeParse({})).toEqual({
    success: true,
    data: { addresses: [] },
  });
  expect(
    enhancedInputSchemas.batch_decompile.safeParse({ addresses: [""] }).success,
  ).toBe(true);
  expect(
    enhancedInputSchemas.get_call_graph.safeParse({ address: "" }).success,
  ).toBe(true);
  expect(
    enhancedInputSchemas.find_xrefs_to_name.safeParse({ name: "" }).success,
  ).toBe(true);
  expect(
    enhancedInputSchemas.trace_call_path.safeParse({ start: "", goal: "" })
      .success,
  ).toBe(true);
  expect(
    enhancedInputSchemas.batch_decompile.safeParse({ addresses: ["0x1000"] }),
  ).toEqual({
    success: true,
    data: { addresses: ["0x1000"] },
  });
  expect(
    examplesFor("batch_decompile", enhancedInputSchemas.batch_decompile),
  ).toEqual([
    {
      title: "Example batch decompile request",
      input: { addresses: ["0x1000"] },
    },
  ]);
});
