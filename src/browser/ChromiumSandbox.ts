/** Host selection for whether REA-launched Chromium runs without its sandbox. */
export const CHROMIUM_NO_SANDBOX_VARIABLE = "REA_BROWSER_NO_SANDBOX";

/**
 * Decide whether REA-launched Chromium keeps its sandbox.
 *
 * Playwright disables the Chromium sandbox unless the launch asks for it, so
 * every launch passes this decision explicitly. Launches run without the
 * sandbox by default, so hosts that cannot create it (root, containers
 * without user namespaces) still start the browser. Set
 * {@link CHROMIUM_NO_SANDBOX_VARIABLE}=false to keep the sandbox. Termux's
 * Chromium has no usable sandbox.
 */
export const chromiumSandboxEnabled = (
  environment: Readonly<Record<string, string | undefined>>,
  platform: NodeJS.Platform,
): boolean =>
  platform !== "android" &&
  environment[CHROMIUM_NO_SANDBOX_VARIABLE] === "false";

const LAUNCH_REMEDIATION =
  "Review the selected executable and startup diagnostics, then correct the launch configuration before retrying.";

/**
 * Remediation for a Chromium launch that failed before the browser connected.
 *
 * Chromium reports an unusable sandbox through several unrelated messages (no
 * namespace support, a misconfigured setuid helper, a refused namespace move,
 * a root user), so REA does not classify the startup log. A sandboxed launch
 * adds the opt-out; the retained diagnostics show whether it applies.
 */
export const chromiumLaunchRemediation = (sandbox: boolean): string =>
  sandbox
    ? `${LAUNCH_REMEDIATION} If the startup diagnostics show that Chromium could not start its sandbox on this host, enable the host's sandbox support or unset ${CHROMIUM_NO_SANDBOX_VARIABLE} to launch it without the sandbox.`
    : LAUNCH_REMEDIATION;
