// The unsaved forms on screen, each by the question it asks before the person leaves. A link's click is
// caught by the form's own guard; a move that has no click (a menu item with an `href` goes straight to
// the router) comes through `throughLeaveGuard`, which the provider wraps `navigate` in.
type Ask = (go: () => void) => void;

export const leaveQuestions = new Set<Ask>();

let passing = false;
let passedAt = 0;

/** A move the person agreed to is on its way: every guard lets it by. */
export const isPassing = () => passing;

/** The page is unloading because of that move: the browser's own question is not asked on top. */
export const justPassed = () => Date.now() - passedAt < 1000;

/** Runs the move the person agreed to, past every guard on the screen. */
export function pass(go: () => void) {
  passing = true;
  passedAt = Date.now();
  try {
    go();
  } finally {
    passing = false;
  }
}

/** A jump inside the page (its own address, or a place in it by `#`) loses nothing: it is not a leave. */
export const staysOnPage = (to: URL) =>
  to.origin === window.location.origin &&
  to.pathname === window.location.pathname &&
  to.search === window.location.search;

/** Runs a move that has no click to catch: asked first while a form on screen is unsaved. */
export function throughLeaveGuard(go: () => void) {
  const [ask] = leaveQuestions;
  if (ask && !passing) ask(go);
  else go();
}
