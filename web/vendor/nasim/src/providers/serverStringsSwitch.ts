// The switch for the server-side words (reactAriaStrings.ts), on its own and importing nothing, so a
// server's start-up file or a build config can read it without the library. It lives on `globalThis`:
// a server may hold several copies of this module, and one process has one answer.
const KEPT = Symbol.for('nasim.reactAria.serverStrings.kept');

const host = globalThis as unknown as Record<symbol, boolean | undefined>;

/**
 * Leaves React Aria's server-side words as React Aria has them. Nasim answers them in Persian for the whole
 * process, so a server that also renders pages without Nasim (a marketing site beside a dashboard) sends
 * those pages Persian attributes their browsers do not repeat: a hydration mismatch. Call it once on that
 * server, at any time before it renders (in Next, `register` of `instrumentation.ts`). Browsers are not
 * affected; on that server the few words React Aria writes itself (a breadcrumb list's name, a drag
 * handle's) come out in English in a dashboard's server HTML too, and React leaves an attribute as the
 * server sent it, so keep the dashboard on a server of its own when it can be.
 */
export function keepReactAriaServerStrings(): void {
  host[KEPT] = true;
}

export const areReactAriaServerStringsKept = (): boolean => Boolean(host[KEPT]);
