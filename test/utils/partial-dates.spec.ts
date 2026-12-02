import { anyDateToDate, formatFuzzyDate, formatFuzzyDateIso, formatFuzzyTime, parseFuzzyDate, sameFuzzyDate } from '../../src/utils/dates'
import { parsePrimitive } from '../../src/utils/primitive'
import { extractDatePrimitive, extractDateTimePrimitive, isInvalidDateTimeInput } from '../../src/components/icure-text-field/primitive-extractors'

// A Partial date (CONTEXT.md) is a date known only to the year or to the month, stored as the year alone or padded
// with zeros (2024 or 20240000), or as year and month alone or padded (202403 or 20240300).
describe('partial dates', () => {
	describe('parseFuzzyDate', () => {
		it('reads every stored form of a partial date', () => {
			expect(parseFuzzyDate(2024)).toEqual({ year: 2024 })
			expect(parseFuzzyDate(20240000)).toEqual({ year: 2024 })
			expect(parseFuzzyDate(202403)).toEqual({ year: 2024, month: 3 })
			expect(parseFuzzyDate(20240300)).toEqual({ year: 2024, month: 3 })
		})

		it('reads full dates and date-times', () => {
			expect(parseFuzzyDate(20240315)).toEqual({ year: 2024, month: 3, day: 15 })
			expect(parseFuzzyDate(20240315143005)).toEqual({ year: 2024, month: 3, day: 15, hours: 14, minutes: 30, seconds: 5 })
			expect(parseFuzzyDate(20240300000000)).toEqual({ year: 2024, month: 3, hours: 0, minutes: 0, seconds: 0 })
		})

		it('rejects impossible dates', () => {
			expect(parseFuzzyDate(20241301)).toBeUndefined()
			expect(parseFuzzyDate(20240231)).toBeUndefined()
			// A day without a month is not a partial date.
			expect(parseFuzzyDate(20240015)).toBeUndefined()
			expect(parseFuzzyDate(20240315256000)).toBeUndefined()
		})

		it('does not read epoch milliseconds as a fuzzy date', () => {
			expect(parseFuzzyDate(1710460800000)).toBeUndefined()
		})
	})

	describe('sameFuzzyDate', () => {
		it('equates the short and padded forms of a date', () => {
			expect(sameFuzzyDate(2024, 20240000)).toBe(true)
			expect(sameFuzzyDate(202403, 20240300)).toBe(true)
			expect(sameFuzzyDate(20240300, 20240300000000)).toBe(true)
		})

		it('tells different dates apart', () => {
			expect(sameFuzzyDate(2024, 20240100)).toBe(false)
			expect(sameFuzzyDate(20240315, 20240315143000)).toBe(false)
			expect(sameFuzzyDate(20241301, 20241301)).toBe(false)
		})
	})

	describe('anyDateToDate', () => {
		it('places a partial date on the first day of its period', () => {
			expect(anyDateToDate(2024)).toEqual(new Date(2024, 0, 1))
			expect(anyDateToDate(20240000)).toEqual(new Date(2024, 0, 1))
			expect(anyDateToDate(202403)).toEqual(new Date(2024, 2, 1))
			expect(anyDateToDate(20240300)).toEqual(new Date(2024, 2, 1))
		})

		it('keeps reading full fuzzy dates and epoch milliseconds', () => {
			expect(anyDateToDate(20240315)).toEqual(new Date(2024, 2, 15))
			expect(anyDateToDate(20240315143005)).toEqual(new Date(2024, 2, 15, 14, 30, 5))
			expect(anyDateToDate(1710460800000)).toEqual(new Date(1710460800000))
		})

		it('returns undefined rather than an Invalid Date for an impossible fuzzy date', () => {
			expect(anyDateToDate(20241301)).toBeUndefined()
			expect(anyDateToDate(20240315256000)).toBeUndefined()
		})
	})

	describe('formatting', () => {
		it('shows the unknown parts of a partial date as dashes, the form the date field accepts back', () => {
			expect(formatFuzzyDate(20240315)).toBe('15/03/2024')
			expect(formatFuzzyDate(20240300)).toBe('--/03/2024')
			expect(formatFuzzyDate(202403)).toBe('--/03/2024')
			expect(formatFuzzyDate(20240000)).toBe('--/--/2024')
			expect(formatFuzzyDate(2024)).toBe('--/--/2024')
			expect(formatFuzzyDate(20240300143000)).toBe('--/03/2024')
		})

		it('formats epoch milliseconds in local time', () => {
			expect(formatFuzzyDate(+new Date(2024, 2, 15, 10))).toBe('15/03/2024')
		})

		it('formats nothing for an impossible date', () => {
			expect(formatFuzzyDate(20241301)).toBe('')
			expect(formatFuzzyDate(undefined)).toBe('')
		})

		it('formats the time of a date-time', () => {
			expect(formatFuzzyTime(20240315143005)).toBe('14:30:05')
			expect(formatFuzzyTime(20240300143000)).toBe('14:30:00')
			expect(formatFuzzyTime(20240315)).toBe('00:00:00')
		})

		it('formats an ISO-style date that stops at the known parts', () => {
			expect(formatFuzzyDateIso(2024)).toBe('2024')
			expect(formatFuzzyDateIso(20240300)).toBe('2024-03')
			expect(formatFuzzyDateIso(20240315)).toBe('2024-03-15')
			expect(formatFuzzyDateIso(20240315000000)).toBe('2024-03-15')
			expect(formatFuzzyDateIso(20240315143005)).toBe('2024-03-15 14:30:05')
		})
	})

	describe('what formulas see', () => {
		it('a Date on the first day of the period, and text that keeps the unknown parts unknown', () => {
			expect(parsePrimitive({ type: 'datetime', value: 20240300 })).toEqual(new Date(2024, 2, 1))
			expect(parsePrimitive({ type: 'datetime', value: 20240300 }, true)).toBe('--/03/2024')
			expect(parsePrimitive({ type: 'datetime', value: 2024 }, true)).toBe('--/--/2024')
			expect(parsePrimitive({ type: 'datetime', value: 20240315 }, true)).toBe(new Date(2024, 2, 15).toLocaleString())
		})
	})

	describe('entry in the date field', () => {
		it('reads an unknown day or an unknown day and month as a partial date', () => {
			expect(extractDatePrimitive('--/03/2024')).toEqual({ type: 'datetime', value: 20240300 })
			expect(extractDatePrimitive('--/--/2024')).toEqual({ type: 'datetime', value: 20240000 })
		})

		it('still reads a full date', () => {
			expect(extractDatePrimitive('15/03/2024')).toEqual({ type: 'datetime', value: 20240315 })
		})

		it('rejects a day without a month, an unfinished year and an impossible month', () => {
			expect(extractDatePrimitive('15/--/2024')).toBeUndefined()
			expect(extractDatePrimitive('--/--/20--')).toBeUndefined()
			expect(extractDatePrimitive('--/13/2024')).toBeUndefined()
			expect(isInvalidDateTimeInput('date', '15/--/2024', undefined, extractDatePrimitive('15/--/2024'))).toBe(true)
		})

		it('treats the bare mask as no answer', () => {
			expect(extractDatePrimitive('--/--/----')).toBeUndefined()
			expect(isInvalidDateTimeInput('date', '--/--/----', undefined, undefined)).toBe(false)
		})

		it('round trips through the display format', () => {
			for (const v of [20240315, 20240300, 20240000]) expect(extractDatePrimitive(formatFuzzyDate(v))).toEqual({ type: 'datetime', value: v })
		})
	})

	describe('entry in the date-time field', () => {
		it('reads a partial date with a time, and round trips through the display format', () => {
			for (const v of [20240315143005, 20240300143000, 20240000000000]) {
				expect(extractDateTimePrimitive(formatFuzzyDate(v), formatFuzzyTime(v))).toEqual({ type: 'datetime', value: v })
			}
		})

		it('rejects an unfinished or impossible time', () => {
			expect(extractDateTimePrimitive('15/03/2024', '14:--:--')).toBeUndefined()
			expect(extractDateTimePrimitive('15/03/2024', '25:00:00')).toBeUndefined()
			expect(extractDateTimePrimitive('15/--/2024', '14:00:00')).toBeUndefined()
		})
	})
})
