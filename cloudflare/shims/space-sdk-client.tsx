// Cloudflare replacement for `@hatch/space-sdk/client` (browser side).
// Aliased in only for the Cloudflare build; the Muse build uses the real
// SDK. Implements the surface the client uses: createActionClient (POST
// {action, args} to /api/actions on the Pages worker), spaceQueryClient,
// and SafeAreaTopScrim.
import { QueryClient } from "@tanstack/react-query";
import type { input as ZodInput, ZodType } from "zod";

export class SpaceActionError extends Error {
  readonly status: number;
  readonly issues: readonly unknown[];
  constructor(message: string, status: number, issues: readonly unknown[] = []) {
    super(message);
    this.name = "SpaceActionError";
    this.status = status;
    this.issues = issues;
  }
}

export const spaceQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) =>
        !(error instanceof SpaceActionError && error.status >= 400 && error.status < 500) && failureCount < 2,
      refetchOnWindowFocus: false,
    },
  },
});

type ClientActionShape = { request: ZodType; response: ZodType };
export type ActionClient<A extends Record<string, ClientActionShape>> = {
  [K in keyof A]: (args: ZodInput<A[K]["request"]>) => Promise<import("zod").infer<A[K]["response"]>>;
};
export type ApiRequest<C extends Record<string, (args: never) => Promise<unknown>>, K extends keyof C> =
  Parameters<C[K]>[0];
export type ApiResponse<C extends Record<string, (args: never) => Promise<unknown>>, K extends keyof C> =
  Awaited<ReturnType<C[K]>>;

export function createActionClient<A extends Record<string, ClientActionShape>>(
  options?: { endpoint?: string; fetch?: typeof globalThis.fetch },
): ActionClient<A> {
  const endpoint = options?.endpoint ?? "/api/actions";
  const doFetch = options?.fetch ?? globalThis.fetch.bind(globalThis);
  return new Proxy({}, {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      return async (args: unknown) => {
        let res: Response;
        try {
          res = await doFetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: prop, args: args ?? {} }),
          });
        } catch {
          throw new SpaceActionError("Couldn't reach the server — check your connection and try again.", 0);
        }
        const body = (await res.json().catch(() => null)) as
          | { error?: string; issues?: unknown[] }
          | null;
        if (!res.ok) {
          throw new SpaceActionError(
            body?.error ?? "Something went wrong — please try again.",
            res.status,
            body?.issues ?? [],
          );
        }
        return body;
      };
    },
  }) as ActionClient<A>;
}

/** Top safe-area scrim: a spacer that keeps content below the notch /
 *  status bar on phones, matching the SDK component's job. */
export function SafeAreaTopScrim(props: { backgroundColor?: string }) {
  return (
    <div
      aria-hidden
      style={{
        height: "env(safe-area-inset-top, 0px)",
        backgroundColor: props.backgroundColor ?? "transparent",
      }}
    />
  );
}
