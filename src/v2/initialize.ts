/**
 * What the ACP v2 `initialize` response advertises: the session capabilities,
 * and the v2 form of the auth methods, which the shared auth modules build in
 * v1 terms (`auth-methods.ts`).
 */
import { RequestError, type AuthMethod } from "@agentclientprotocol/sdk/unstable";
import type * as v2 from "@agentclientprotocol/sdk/experimental/v2/unstable";
import type { LodyExtensionCapabilities, RateLimitsGetRequest } from "acp-extension-core";
import { SYSTEM_PROMPT_CAPABILITY } from "../client-system-prompt.js";
import { SESSION_OPTIONS_CAPABILITY } from "../initial-config-options.js";
import { LODY_SESSION_ARCHIVE_CAPABILITY } from "../session-index/lody-archive.js";
import { SESSION_STATUS_CAPABILITY } from "../session-status.js";
import { GOAL_ACTIONS } from "../goal-extension.js";

/**
 * Lody extension capabilities advertised on ACP v2: retains every Lody extension
 * not covered by standard ACP v2 (or still needed for backwards compatibility such
 * as native archive and turn-addressed fork fallback).
 */
export const CLAUDE_LODY_V2_CAPABILITIES = {
  sessionTitle: { version: 1 },
  usage: { version: 1 },
  rateLimits: { version: 1, query: true },
  forkAtTurn: { version: 1 },
  goal: { version: 1, actions: GOAL_ACTIONS },
  sessionArchive: LODY_SESSION_ARCHIVE_CAPABILITY,
} as const satisfies LodyExtensionCapabilities;

/** Whether the v2 client declared Lody extension metadata (`_meta.lody` or `_meta['ai.lody/*']`) in `initialize`. */
export function isLodyClient(capabilities: v2.ClientCapabilities | null | undefined): boolean {
  const meta = capabilities?._meta;
  if (typeof meta !== "object" || meta === null || Array.isArray(meta)) return false;
  const lody = (meta as Record<string, unknown>).lody;
  if (typeof lody === "object" && lody !== null && !Array.isArray(lody)) return true;
  return Object.keys(meta).some((key) => key.startsWith("ai.lody/"));
}

/** Validates `_lody/rate_limits/get` request params. */
export function parseRateLimitsGetRequest(params: unknown): RateLimitsGetRequest {
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    throw RequestError.invalidParams(undefined, "rate limit params must be an object");
  }
  const { sessionId, accountId, modelId } = params as Record<string, unknown>;
  for (const [name, value] of Object.entries({ sessionId, accountId, modelId })) {
    if (value !== undefined && typeof value !== "string") {
      throw RequestError.invalidParams(undefined, `${name} must be a string`);
    }
  }
  return {
    ...(typeof sessionId === "string" ? { sessionId } : {}),
    ...(typeof accountId === "string" ? { accountId } : {}),
    ...(typeof modelId === "string" ? { modelId } : {}),
  };
}

/**
 * The session capabilities that the v2 core serves.
 *
 * - The session baseline: `session/new`, `list`, `resume` (with replay),
 *   `close`, `prompt`, `cancel`, and `update`.
 * - `session/delete`, `session/fork` (which returns a session the client can
 *   prompt at once), and `additionalDirectories`.
 * - The prompt content and MCP transports that the v1 `initialize` lists too:
 *   images, embedded context, HTTP servers, and servers that the client
 *   serves over the ACP connection (`acp`). v2 has no SSE transport.
 * - `systemPrompt`, in `append` and `override` mode.
 * - `session/status` (unstable), with the foreground state of an open session.
 * - `session/options` (unstable), and `configOptions` on `session/new` and
 *   `session/resume`.
 */
export const V2_SESSION_CAPABILITIES: v2.SessionCapabilities = {
  prompt: { image: {}, embeddedContext: {} },
  mcp: { stdio: {}, http: {}, acp: {} },
  delete: {},
  fork: {},
  additionalDirectories: {},
  systemPrompt: SYSTEM_PROMPT_CAPABILITY,
  status: SESSION_STATUS_CAPABILITY,
  options: SESSION_OPTIONS_CAPABILITY,
  // `session/set_title`.
  title: {},
};

/** v2 names the id of a method `methodId`, requires `type`, and lists `env` as name and value pairs. */
export function v2AuthMethod(method: AuthMethod): v2.AuthMethod {
  if ("type" in method && method.type === "terminal") {
    const { id, env, ...terminal } = method;
    return {
      ...terminal,
      methodId: id,
      ...(env ? { env: Object.entries(env).map(([name, value]) => ({ name, value })) } : {}),
    };
  }
  const { id, ...agent } = method;
  return { ...agent, methodId: id, type: "agent" };
}
