import { describe, expect, it, vi } from "vitest";
import type { Stats } from "node:fs";
import { lookupExecutable } from "./ExecutableLookup.js";

const loopError = (): NodeJS.ErrnoException =>
  Object.assign(new Error("too many symbolic links"), { code: "ELOOP" });

const bounds = (movePastEveryError: boolean) => ({
  platform: "linux" as const,
  movePastEveryError,
  stat: async (path: string): Promise<Stats> => {
    if (path === "/loop/tool") throw loopError();
    if (path === "/usr/bin/tool") return { isFile: () => true } as Stats;
    throw Object.assign(new Error("missing"), { code: "ENOENT" });
  },
  access: async (): Promise<void> => undefined,
});

describe("lookupExecutable", () => {
  it("stops at a symlink loop where a native search can stop", async () => {
    const lookup = await lookupExecutable(
      "tool",
      () => "/",
      "/loop:/usr/bin",
      bounds(false),
    );
    expect(lookup).toMatchObject({
      status: "missing",
      stoppedAt: { candidate: "/loop/tool", code: "ELOOP" },
    });
  });

  it("moves past a symlink loop to a later PATH entry when asked", async () => {
    const lookup = await lookupExecutable(
      "tool",
      () => "/",
      "/loop:/usr/bin",
      bounds(true),
    );
    expect(lookup).toEqual({ status: "found", path: "/usr/bin/tool" });
  });

  it("keeps cancellation visible when every PATH entry exceeds the host limit", async () => {
    const directory = `/${"x".repeat(4096)}`;
    const stat = vi.fn(async () => {
      throw new Error("unexpected stat");
    });
    const lookup = (signal: AbortSignal) =>
      lookupExecutable("tool", () => "/", directory, {
        platform: "linux",
        stat,
        signal,
      });
    expect(await lookup(new AbortController().signal)).toMatchObject({
      status: "missing",
    });
    expect(await lookup(AbortSignal.abort())).toEqual({
      status: "interrupted",
      by: "cancellation",
      candidate: `${directory}/tool`,
    });
    expect(stat).not.toHaveBeenCalled();
  });
});
