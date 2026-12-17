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
 * layer supplies for a different endpoint. The written row's members are the
 * entry's own: the writer already bound them to the URL's origin. Every other
 * layer that sets a member must itself select a remote URL on the same origin;
 * a layer that sets one without its own URL, or for another origin, makes the
 * member foreign. Attribution is per layer, not per merged row, so headers from
 * one layer are never vouched for by a URL from another, and a merged value is
 * accepted only when every layer that contributed to it qualifies.
 */
export const foreignRemoteAuthentication = (
  target: ClientRegistrationTarget,
  url: string,
  effective: unknown,
  /** The rea row of every layer other than the write target, in any order. */
  otherLayerRows: readonly unknown[],
): readonly string[] => {
  const row = clientConfigurationRecordSchema.safeParse(effective);
  if (!row.success) return [];
  const origin = urlOrigin(url);
  const layers = otherLayerRows.flatMap((value) => {
    const parsed = clientConfigurationRecordSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
  return Object.keys(row.data).filter(
    (key) =>
      AUTHENTICATION_MEMBER.test(key) &&
      layers.some(
        (layer) =>
          Object.hasOwn(layer, key) &&
          (origin === undefined ||
            urlOrigin(clientRemoteRegistrationUrl(layer, target)) !== origin),
      ),
  );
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
