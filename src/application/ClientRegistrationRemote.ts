import { ConfigurationError } from "../domain/configurationErrors.js";
import { err, ok, type Result } from "../domain/result.js";
import {
  clientConfigurationEnvironmentKey,
  clientRegistrationEntry,
  clientRegistrationLauncherEntry,
  clientServerRowsReplace,
  openCodeDisabled,
} from "./ClientConfigurationDocument.js";
import {
  clientConfigurationRecordSchema,
  clientConfigurationValuesEqual,
} from "./ClientConfigurationValues.js";
import type {
  ClientRegistrationConnectionProfile,
  ClientRegistrationTarget,
  ClientRemoteConnectionProfile,
} from "./ClientRegistrationProfile.js";
import { clientRegistrationSource } from "./ClientRegistrationSource.js";

type RemoteProfile = Extract<ClientRemoteConnectionProfile, { kind: "http" }>;

/** Members that only a local launcher entry carries, in any dialect. */
const LAUNCHER_MEMBERS = ["command", "args", "cmd"] as const;

/** The selected client's remote writer, or a precise reason it has none. */
export const clientRemoteProfile = (
  target: ClientRegistrationTarget,
  displayName: string = target.profile.nativeClient,
): Result<RemoteProfile, ConfigurationError> => {
  const remote = target.profile.remote;
  if (remote?.kind === "http") return ok(remote);
  return err(
    new ConfigurationError(
      remote?.kind === "unavailable"
        ? remote.reason
        : `${displayName}'s native settings have no remote MCP server entry that REA can write. Configure the remote server in ${displayName}'s own settings, or register a local launcher; no settings were written.`,
      {
        settings: [{ setting: "command", constraint: "Remote MCP server URL" }],
      },
    ),
  );
};

/** The exact native members a remote registration of `url` writes. */
export const clientRemoteEntry = (
  remote: RemoteProfile,
  url: string,
): Record<string, unknown> => ({
  ...remote.selectors,
  [remote.urlField]: url,
});

const connectionMembers = (
  connection: ClientRegistrationConnectionProfile,
): readonly string[] =>
  connection.kind === "cline"
    ? ["transport", "type", "transportType", "url"]
    : connection.kind === "commandcode"
      ? ["transport", "type", "url"]
      : connection.kind === "flat"
        ? connection.fields
        : [];

/** Every member that selects or configures a connection rather than policy. */
const supersededMembers = (
  target: ClientRegistrationTarget,
  remote: RemoteProfile,
): ReadonlySet<string> =>
  new Set([
    ...LAUNCHER_MEMBERS,
    ...Object.keys(clientRegistrationLauncherEntry(target.dialect, ["rea"])),
    ...connectionMembers(target.profile.connection),
    ...Object.keys(remote.selectors ?? {}),
    remote.urlField,
    ...(remote.stdioOnly ?? [
      clientConfigurationEnvironmentKey(target.dialect),
      "cwd",
    ]),
  ]);

/**
 * Members that carry authentication in some client's remote entry (headers,
 * bearer token variables, OAuth settings, request options). They belong to the
 * endpoint they were written for.
 */
const AUTHENTICATION_MEMBER =
  /header|auth|token|bearer|cookie|secret|credential|password|api[-_]?key|requestinit/iu;

const urlOrigin = (url: string | undefined): string | undefined =>
  url === undefined ? undefined : URL.parse(url)?.origin;

/**
 * Write the client's native remote entry, preserving its own policy members
 * (timeouts, tool filters, activation) and superseding the launcher and any
 * other transport selector. Authentication members are kept only when the
 * previous entry already selected the same origin, so a registration never
 * sends one server's credentials to another host. Defaults never override an
 * explicitly configured lower layer.
 */
export const replaceClientRegistrationRemote = (
  target: ClientRegistrationTarget,
  url: string,
  previous: unknown,
  inherited?: unknown,
  /** The client name the person selected, for a refusal. */
  displayName?: string,
): Result<Record<string, unknown>, ConfigurationError> => {
  if (target.profile.connection.kind === "unavailable")
    return err(new ConfigurationError(target.profile.connection.reason));
  const remote = clientRemoteProfile(target, displayName);
  if (!remote.ok) return remote;
  const superseded = supersededMembers(target, remote.value);
  const { source } = clientRegistrationSource(previous, target.profile);
  const keep = (record: Record<string, unknown> | undefined) =>
    Object.fromEntries(
      Object.entries(record ?? {}).filter(([key]) => !superseded.has(key)),
    );
  const previousOrigin = urlOrigin(clientRemoteRegistrationUrl(source, target));
  const sameEndpoint =
    previousOrigin !== undefined && previousOrigin === urlOrigin(url);
  const retained = Object.fromEntries(
    Object.entries(keep(source)).filter(
      ([key]) => sameEndpoint || !AUTHENTICATION_MEMBER.test(key),
    ),
  );
  const defaults = keep(clientRegistrationEntry(target.dialect, ["rea"], {}));
  const inheritedPolicy = clientConfigurationRecordSchema.safeParse(
    clientServerRowsReplace(target.dialect) ? undefined : inherited,
  );
  if (inheritedPolicy.success)
    for (const key of Object.keys(defaults))
      if (Object.hasOwn(inheritedPolicy.data, key)) delete defaults[key];
  if (
    target.dialect === "opencode" &&
    (openCodeDisabled(retained, target.dialect) !== undefined ||
      (inheritedPolicy.success &&
        openCodeDisabled(inheritedPolicy.data, target.dialect) !== undefined))
  )
    delete defaults.enabled;
  return ok({
    ...clientRemoteEntry(remote.value, url),
    ...defaults,
    ...retained,
  });
};

/**
 * Authentication members of the effective entry that another configuration
 * layer supplies for a different endpoint. A member counts as the entry's own
 * when the written row carries the same value (the writer already bound it to
 * the URL's origin) or when a lower layer that selects the same origin carries
 * it. Anything else, such as headers inherited from a launcher row, from a
 * lower layer for another host, or from a higher layer, would be sent to the
 * new URL with credentials meant for someone else.
 */
export const foreignRemoteAuthentication = (
  target: ClientRegistrationTarget,
  url: string,
  effective: unknown,
  written: unknown,
  inherited: unknown,
): readonly string[] => {
  const row = clientConfigurationRecordSchema.safeParse(effective);
  if (!row.success) return [];
  const own = clientConfigurationRecordSchema.safeParse(written);
  const lower = clientConfigurationRecordSchema.safeParse(inherited);
  const origin = urlOrigin(url);
  const lowerSameOrigin =
    lower.success &&
    origin !== undefined &&
    urlOrigin(clientRemoteRegistrationUrl(lower.data, target)) === origin;
  return Object.keys(row.data).filter((key) => {
    if (!AUTHENTICATION_MEMBER.test(key)) return false;
    if (
      own.success &&
      Object.hasOwn(own.data, key) &&
      clientConfigurationValuesEqual(own.data[key], row.data[key])
    )
      return false;
    return !(lowerSameOrigin && Object.hasOwn(lower.data, key));
  });
};

/**
 * The URL of a remote entry in this client's native remote shape. A row that
 * still names a launcher is not remote, whatever URL members it carries.
 */
export const clientRemoteRegistrationUrl = (
  value: unknown,
  target: ClientRegistrationTarget,
): string | undefined => {
  const remote = target.profile.remote;
  if (remote?.kind !== "http") return undefined;
  const parsed = clientConfigurationRecordSchema.safeParse(value);
  if (!parsed.success) return undefined;
  const row = parsed.data;
  if (LAUNCHER_MEMBERS.some((member) => Object.hasOwn(row, member)))
    return undefined;
  const url = row[remote.urlField];
  if (typeof url !== "string") return undefined;
  for (const [member, selected] of Object.entries(remote.selectors ?? {}))
    if (row[member] !== selected) return undefined;
  return url;
};

/** Admit an effective row only when it selects exactly the requested remote URL. */
export const admitClientRemoteConnection = (
  value: unknown,
  target: ClientRegistrationTarget,
  url: string,
): boolean => {
  const selected = clientRemoteRegistrationUrl(value, target);
  return (
    selected !== undefined && clientConfigurationValuesEqual(selected, url)
  );
};
