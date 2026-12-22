/** What every server action returns to the page. */
export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

export const ok = <T = void>(data?: T): ActionResult<T> => ({ ok: true, data: data as T });
export const fail = (error: string): ActionResult<never> => ({ ok: false, error });

/** An error whose message is safe to show the user as is. */
export class UserError extends Error {}

/**
 * Runs an action body and turns thrown errors into a failed result. Only a
 * UserError's message reaches the page; anything else is logged and hidden.
 */
export async function attempt<T>(body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return ok(await body());
  } catch (err) {
    if (err instanceof UserError) return fail(err.message);
    // redirect() and notFound() work by throwing: let them through.
    if (err instanceof Error && "digest" in err) throw err;
    console.error(err);
    return fail("Something went wrong. Try again.");
  }
}
