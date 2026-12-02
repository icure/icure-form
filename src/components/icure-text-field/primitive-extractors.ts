import { format, isValid, parse } from 'date-fns'
import { PrimitiveType } from '../model'
import { parseFuzzyDate } from '../../utils/dates'

/**
 * Convert a `dd/MM/yyyy` text into a `datetime` primitive holding a `yyyyMMdd`
 * value, where a zero day or month marks a Partial date. Returns `undefined`
 * for empty, unfinished or impossible input.
 */
export const extractDatePrimitive = (text: string | undefined): PrimitiveType | undefined => {
	// An unknown day, or an unknown day and month, is left as dashes: `--/03/2024`, `--/--/2024` (a Partial date, stored
	// as `20240300`, `20240000`). A day without a month is not a date.
	const match = /^(\d\d|--)\/(\d\d|--)\/(\d{4})$/.exec(text ?? '')
	if (!match) return undefined
	const [, day, month, year] = match
	if (month === '--' && day !== '--') return undefined
	const value = parseInt(year) * 10000 + (month === '--' ? 0 : parseInt(month)) * 100 + (day === '--' ? 0 : parseInt(day))
	return parseFuzzyDate(value) ? { type: 'datetime', value } : undefined
}

/**
 * Convert a `HH:mm:ss` text into a `datetime` primitive holding a `HHmmss`
 * value. Placeholder text (starting with `--:`) and unparseable input yield
 * `undefined`. `parse` yields an Invalid Date for impossible input and `format`
 * throws on one, hence the `isValid` guard.
 */
export const extractTimePrimitive = (text: string | undefined): PrimitiveType | undefined => {
	if (!text || text.startsWith('--:')) return undefined
	const parsed = parse(text.replaceAll('-', '0'), 'HH:mm:ss', new Date())
	return isValid(parsed) ? { type: 'datetime', value: parseInt(format(parsed, 'HHmmss')) } : undefined
}

/**
 * Convert a `dd/MM/yyyy` date text and a `HH:mm:ss` time text into a `datetime`
 * primitive holding a `yyyyMMddHHmmss` value. The date is read as by
 * {@link extractDatePrimitive}, so it may be a Partial date; the time must be
 * complete. Missing parts or unparseable input yield `undefined`.
 */
export const extractDateTimePrimitive = (dateText: string | undefined, timeText: string | undefined): PrimitiveType | undefined => {
	const date = extractDatePrimitive(dateText)
	const time = /^(\d\d):(\d\d):(\d\d)$/.exec(timeText ?? '')
	if (!date || !time) return undefined
	const value = (date.value as number) * 1000000 + parseInt(time[1]) * 10000 + parseInt(time[2]) * 100 + parseInt(time[3])
	return parseFuzzyDate(value) ? { type: 'datetime', value } : undefined
}

export type DateTimeSchemaName = 'date' | 'time' | 'date-time'

/** True for the three schemas whose text is parsed into a datetime primitive. */
export const isDateTimeSchemaName = (schema: string): schema is DateTimeSchemaName => schema === 'date' || schema === 'time' || schema === 'date-time'

/**
 * True when the text carries at least one entered digit, i.e. it is more than
 * the empty mask (`--/--/----`, `--:--:--`). This is what separates an empty
 * field (passes) from one the user typed into.
 */
export const hasEnteredValue = (text: string | undefined): boolean => /\d/.test(text ?? '')

/**
 * True when a date/time field has been typed into but its text does not parse
 * to a value. `extracted` is the result the field already computed with the
 * matching `extract*Primitive` helper. Empty/all-mask input is not invalid.
 * For `date-time`, either part carrying a digit counts as "entered".
 */
export const isInvalidDateTimeInput = (schema: string, firstText: string | undefined, lastText: string | undefined, extracted: PrimitiveType | undefined): boolean => {
	if (!isDateTimeSchemaName(schema)) return false
	const entered = schema === 'date-time' ? hasEnteredValue(firstText) || hasEnteredValue(lastText) : hasEnteredValue(firstText)
	return entered && extracted === undefined
}
