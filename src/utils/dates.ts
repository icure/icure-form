/**
 * A stored fuzzy date, read into its parts. A Partial date (see CONTEXT.md) has no `day`, or neither `day` nor `month`.
 * The time is only present for a date-time.
 */
export interface FuzzyDate {
	year: number
	month?: number
	day?: number
	hours?: number
	minutes?: number
	seconds?: number
}

const pad = (n: number, width = 2) => n.toString().padStart(width, '0')

/** Epoch milliseconds in these ranges fall within a few hours of 1970, so the ranges are read as fuzzy dates. */
const FUZZY_DATE_MIN = 18000000
const FUZZY_DATE_MAX = 25400000
const FUZZY_DATE_TIME_MIN = FUZZY_DATE_MIN * 1000000
const FUZZY_DATE_TIME_MAX = FUZZY_DATE_MAX * 1000000

const datePart = (year: number, month: number, day: number): FuzzyDate | undefined => {
	if (month === 0) return day === 0 ? { year } : undefined
	if (month > 12) return undefined
	if (day === 0) return { year, month }
	return day <= new Date(year, month, 0).getDate() ? { year, month, day } : undefined
}

/**
 * Reads a stored fuzzy date: `yyyy`, `yyyyMM`, `yyyyMMdd` or `yyyyMMddHHmmss`, where a zero month or day marks a Partial
 * date (`20240300`, `20240000`). `undefined` for an impossible date and for any other number, such as epoch milliseconds.
 */
export function parseFuzzyDate(value: number): FuzzyDate | undefined {
	if (!Number.isInteger(value)) return undefined
	if (value >= 1800 && value <= 2539) return { year: value }
	if (value >= 180000 && value <= 253912) return datePart(Math.floor(value / 100), value % 100, 0)
	if (value >= FUZZY_DATE_MIN && value < FUZZY_DATE_MAX) return datePart(Math.floor(value / 10000), Math.floor(value / 100) % 100, value % 100)
	if (value >= FUZZY_DATE_TIME_MIN && value < FUZZY_DATE_TIME_MAX) {
		const date = parseFuzzyDate(Math.floor(value / 1000000))
		const [hours, minutes, seconds] = [Math.floor(value / 10000) % 100, Math.floor(value / 100) % 100, value % 100]
		return date && hours < 24 && minutes < 60 && seconds < 60 ? { ...date, hours, minutes, seconds } : undefined
	}
	return undefined
}

/** True when two stored fuzzy dates are the same date written differently, such as `2024` and `20240000`. */
export function sameFuzzyDate(a: number, b: number): boolean {
	const [pa, pb] = [parseFuzzyDate(a), parseFuzzyDate(b)]
	if (!pa || !pb) return false
	const parts = ['year', 'month', 'day', 'hours', 'minutes', 'seconds'] as const
	return parts.every((k) => (pa[k] ?? 0) === (pb[k] ?? 0))
}

const isFuzzyRange = (value: number) => (value >= FUZZY_DATE_MIN && value < FUZZY_DATE_MAX) || (value >= FUZZY_DATE_TIME_MIN && value < FUZZY_DATE_TIME_MAX)

/** The parts of a stored date: a fuzzy date, or epoch milliseconds read in local time. */
const storedDateParts = (value: number | undefined): FuzzyDate | undefined => {
	if (value === undefined || value === null || Number.isNaN(value)) return undefined
	const fuzzy = parseFuzzyDate(value)
	if (fuzzy || isFuzzyRange(value)) return fuzzy
	const d = new Date(value)
	return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hours: d.getHours(), minutes: d.getMinutes(), seconds: d.getSeconds() }
}

/**
 * A Date for a stored fuzzy date, epoch milliseconds or Date. A Partial date is placed on the first day of its period
 * (`20240300` is 1 March 2024), so formulas computing ages or durations still get a date. An impossible fuzzy date
 * gives `undefined`.
 */
export function anyDateToDate(dateOrEpochOrLongCalendar?: Date | number | undefined): Date | undefined {
	if (dateOrEpochOrLongCalendar === undefined) {
		return undefined
	}
	if (dateOrEpochOrLongCalendar instanceof Date) {
		return anyDateToDate(+dateOrEpochOrLongCalendar)
	}
	if (!dateOrEpochOrLongCalendar && dateOrEpochOrLongCalendar !== 0) {
		return undefined
	}
	const fuzzy = parseFuzzyDate(dateOrEpochOrLongCalendar)
	if (fuzzy) {
		return new Date(fuzzy.year, (fuzzy.month ?? 1) - 1, fuzzy.day ?? 1, fuzzy.hours ?? 0, fuzzy.minutes ?? 0, fuzzy.seconds ?? 0)
	}
	return isFuzzyRange(dateOrEpochOrLongCalendar) ? undefined : new Date(dateOrEpochOrLongCalendar)
}

/**
 * `dd/MM/yyyy` of a stored date. The unknown parts of a Partial date show as dashes (`--/03/2024`, `--/--/2024`): the
 * text the date field's mask accepts back. Empty for no date or an impossible one.
 */
export function formatFuzzyDate(value: number | undefined): string {
	const d = storedDateParts(value)
	return d ? `${d.day ? pad(d.day) : '--'}/${d.month ? pad(d.month) : '--'}/${pad(d.year, 4)}` : ''
}

/** `HH:mm:ss` of a stored date-time; midnight when it carries no time. Empty for no date or an impossible one. */
export function formatFuzzyTime(value: number | undefined): string {
	const d = storedDateParts(value)
	return d ? `${pad(d.hours ?? 0)}:${pad(d.minutes ?? 0)}:${pad(d.seconds ?? 0)}` : ''
}

/** `yyyy[-MM[-dd[ HH:mm:ss]]]`, stopping at the known parts of a Partial date and leaving out a midnight time. */
export function formatFuzzyDateIso(value: number | undefined): string {
	const d = storedDateParts(value)
	if (!d) return ''
	const date = [pad(d.year, 4), d.month && pad(d.month), d.month && d.day && pad(d.day)].filter((x) => x).join('-')
	return d.hours || d.minutes || d.seconds ? `${date} ${formatFuzzyTime(value)}` : date
}

export function dateToFuzzyDate(date: Date): number {
	return parseInt(
		`${date.getFullYear()}${(date.getMonth() + 1).toString().padStart(2, '0')}${date.getDate().toString().padStart(2, '0')}${date.getHours().toString().padStart(2, '0')}${date
			.getMinutes()
			.toString()
			.padStart(2, '0')}${date.getSeconds().toString().padStart(2, '0')}`,
	)
}

export function anyDateToFuzzyDate(dateOrEpochOrLongCalendar: Date | number) {
	const date = anyDateToDate(dateOrEpochOrLongCalendar)
	if (!date) {
		return undefined
	}
	return dateToFuzzyDate(date)
}

export function currentTime() {
	const now = new Date()
	return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`
}

export function currentDate() {
	const now = new Date()
	return `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`
}

export function currentDateTime() {
	return `${currentDate()} ${currentTime()}`
}
