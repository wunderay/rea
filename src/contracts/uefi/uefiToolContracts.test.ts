import { expect, it } from "vitest";
import {
  extractUefiFirmwareRequestSchema,
  inspectUefiFirmwareRequestSchema,
} from "./uefiToolContracts.js";

it("leaves UEFI detail unselected so complete Evidence is the default", () => {
  const inspected = inspectUefiFirmwareRequestSchema.parse({
    path: "/fixtures/flash.fd",
  });
  expect(inspected.detail).toBeUndefined();
  const extracted = extractUefiFirmwareRequestSchema.parse({
    path: "/fixtures/flash.fd",
    output_directory: "/fixtures/out",
  });
  expect(extracted.detail).toBeUndefined();
});

it("admits a view without detail and refuses one with complete detail", () => {
  const view = { kind: "uefi-firmware", collection: "files" };
  expect(
    inspectUefiFirmwareRequestSchema.safeParse({
      path: "/fixtures/flash.fd",
      view,
    }).success,
  ).toBe(true);
  expect(
    inspectUefiFirmwareRequestSchema.safeParse({
      path: "/fixtures/flash.fd",
      detail: "complete",
      view,
    }).success,
  ).toBe(false);
});
