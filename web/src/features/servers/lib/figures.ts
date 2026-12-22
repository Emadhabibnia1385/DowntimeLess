import { formatNumber, formatPercent, t } from "@/strings";

export const percent = (value: number | null | undefined) =>
	value == null ? t.common.none : formatPercent(value);

/** Bits per second as whole megabits. */
export const rate = (value: number | null | undefined) =>
	value == null ? t.common.none : formatNumber(Math.round(value / 1_000_000));
