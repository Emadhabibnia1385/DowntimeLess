export type BarState = "up" | "degraded" | "down" | "nodata";

const LETTERS: Record<string, BarState> = { u: "up", g: "degraded", d: "down", n: "nodata" };

/** The compact string the list endpoint sends (one letter per bar) as states. */
export const statesOf = (bars: string): BarState[] =>
	[...bars].map((letter) => LETTERS[letter] ?? "nodata");
