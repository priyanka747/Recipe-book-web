// Cloudflare replacement for `@hatch/space-sdk/fields`.
// In the Muse build this is a Bun macro that inlines each action request
// field's input attributes (maxLength, min/max, …) from the server schemas.
// On Cloudflare the same limits are enforced by the server (zod) and shown
// as error messages, so the client gets empty attribute objects: spreading
// FIELDS.someAction.someField into an <input> is a no-op. The nested Proxy
// makes any depth of access safe (FIELDS.saveRecipe.data.title, …).

type FieldAttrs = Record<string, string | number | boolean | undefined>;

const fieldProxy: unknown = new Proxy(function () { /* callable no-op */ }, {
  get: () => fieldProxy,
  apply: () => fieldProxy,
  ownKeys: () => [],
  getOwnPropertyDescriptor: () => undefined,
});

type RequestFields<T> = T extends { shape: infer Shape }
  ? { readonly [F in keyof Shape]: RequestFields<Shape[F]> & FieldAttrs }
  : FieldAttrs;

export type ActionFields<A> = {
  readonly [K in keyof A]: A[K] extends { request: infer Req } ? RequestFields<Req> : Record<never, never>;
};

export function actionFields<A>(): ActionFields<A> {
  return fieldProxy as ActionFields<A>;
}
