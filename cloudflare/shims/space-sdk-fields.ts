// Cloudflare replacement for `@hatch/space-sdk/fields`.
// In the Muse build this is a Bun macro that inlines each action request
// field's input attributes (maxLength, min/max, …) from the server schemas.
// On Cloudflare the same limits are enforced by the server (zod) and shown
// as error messages, so the client gets empty attribute objects: spreading
// FIELDS.someAction.someField into an <input> is a no-op. The nested Proxy
// makes any depth of access safe (FIELDS.saveRecipe.data.title, …).

type FieldAttrs = Record<string, string | number | boolean | undefined>;

// The target must be a plain object, NOT a function: spreading
// {...FIELDS.signup.name} enumerates own keys, and a function target has
// non-configurable own keys ("length", "name", "arguments", …) that the
// ownKeys trap is required to report — returning [] for them throws a
// TypeError at render time, which blanked the whole page as soon as any
// form using FIELDS (starting with the sign-in modal) opened.
const fieldProxy: unknown = new Proxy(
  {},
  {
    get: (_target, prop) => (typeof prop === "symbol" ? undefined : fieldProxy),
    ownKeys: () => [],
    getOwnPropertyDescriptor: () => undefined,
  },
);

type RequestFields<T> = T extends { shape: infer Shape }
  ? { readonly [F in keyof Shape]: RequestFields<Shape[F]> & FieldAttrs }
  : FieldAttrs;

export type ActionFields<A> = {
  readonly [K in keyof A]: A[K] extends { request: infer Req } ? RequestFields<Req> : Record<never, never>;
};

export function actionFields<A>(): ActionFields<A> {
  return fieldProxy as ActionFields<A>;
}
