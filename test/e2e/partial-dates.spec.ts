import { test, expect, Page } from '@playwright/test'

// ============================================================
// Partial dates (CONTEXT.md): a date known only to the year or to the month, stored as 2024 / 20240000 or
// 202403 / 20240300. The calendar picker and the masked date fields used to throw ("Invalid time value") on the padded
// forms and to show 01/01/1970 for the short ones; they now show the unknown parts as dashes, and the masked date field
// reads them back.
// ============================================================

const yaml = `
form: Partial dates
sections:
  - section: Dates
    fields:
      - field: Picked
        type: date-picker
        span: 8
      - field: Typed
        type: text-field
        schema: date
        span: 8
      - field: Seen
        type: date-time-picker
        span: 8
`

async function init(page: Page, prefill: { label: string; value: number }[]) {
	const errors: string[] = []
	page.on('pageerror', (e) => errors.push(e.message))
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
	await page.goto('/')
	await page.waitForFunction(() => typeof (window as any).initForm === 'function', { timeout: 10_000 })
	await page.evaluate(
		async ({ y, p }) => (window as any).initForm({ yaml: y, language: 'en', renderer: 'form', prefill: p.map(({ label, value }) => ({ label, primitive: { type: 'datetime', value } })) }),
		{ y: yaml, p: prefill },
	)
	await page.waitForTimeout(800)
	return errors
}

// The text shown by the editor of a field, found by its tag through every shadow root.
async function shownText(page: Page, tag: string): Promise<string | null> {
	return await page.evaluate((t: string) => {
		const find = (root: Document | ShadowRoot, sel: string): Element | null => {
			const hit = root.querySelector(sel)
			if (hit) return hit
			for (const el of Array.from(root.querySelectorAll('*'))) {
				const sr = (el as HTMLElement).shadowRoot
				const inner = sr && find(sr, sel)
				if (inner) return inner
			}
			return null
		}
		const host = find(document, t)
		const editor = host && find(host.shadowRoot ?? (host as any), '#editor, .ProseMirror')
		return editor?.textContent?.trim() ?? null
	}, tag)
}

async function editorPoint(page: Page, schema: string): Promise<{ x: number; y: number } | null> {
	return await page.evaluate((sch: string) => {
		const find = (root: Document | ShadowRoot, sel: string): Element | null => {
			const hit = root.querySelector(sel)
			if (hit) return hit
			for (const el of Array.from(root.querySelectorAll('*'))) {
				const sr = (el as HTMLElement).shadowRoot
				const inner = sr && find(sr, sel)
				if (inner) return inner
			}
			return null
		}
		const field = find(document, `icure-text-field[schema="${sch}"]`)
		const r = (field?.shadowRoot?.querySelector('.ProseMirror') as HTMLElement | null)?.getBoundingClientRect()
		return r ? { x: r.left + 4, y: r.top + r.height / 2 } : null
	}, schema)
}

// Every stored datetime value, by service label.
const storedDates = async (page: Page): Promise<Record<string, unknown[]>> =>
	await page.evaluate(() => {
		const fvc = (window as any).__currentFvc
		const out: Record<string, unknown[]> = {}
		const values = fvc?.getValues(() => [null]) ?? {}
		for (const [id, versions] of Object.entries(values) as [string, any[]][]) {
			const meta = fvc.getMetadata?.(id, [null])?.[id]?.[0]?.value
			const label = meta?.label ?? id
			out[label] = versions.map((v) => Object.values(v?.value?.content ?? {}).map((c: any) => c?.value)).flat()
		}
		return out
	})

const invalidShown = async (page: Page): Promise<boolean> =>
	await page.evaluate(() => {
		const find = (root: Document | ShadowRoot, sel: string): Element | null => {
			const hit = root.querySelector(sel)
			if (hit) return hit
			for (const el of Array.from(root.querySelectorAll('*'))) {
				const sr = (el as HTMLElement).shadowRoot
				const inner = sr && find(sr, sel)
				if (inner) return inner
			}
			return null
		}
		return !!find(document, '.invalid-value-error')
	})

test.describe('Partial dates', () => {
	test('stored partial dates are shown with dashes for the unknown parts', async ({ page }) => {
		const errors = await init(page, [
			{ label: 'Picked', value: 20240300 },
			{ label: 'Typed', value: 2024 },
			{ label: 'Seen', value: 20240300143000 },
		])
		expect(await shownText(page, 'icure-date-picker-field')).toBe('--/03/2024')
		expect(await shownText(page, 'icure-text-field[schema="date"]')).toBe('--/--/2024')
		expect(await shownText(page, 'icure-text-field[schema="date-time"]')).toBe('--/03/202414:30:00')
		expect(errors).toEqual([])
	})

	test('a full date is shown as before', async ({ page }) => {
		const errors = await init(page, [{ label: 'Picked', value: 20240315 }])
		expect(await shownText(page, 'icure-date-picker-field')).toBe('15/03/2024')
		expect(errors).toEqual([])
	})

	test('typing an unknown day in the date field stores a partial date', async ({ page }) => {
		const errors = await init(page, [])
		const pt = await editorPoint(page, 'date')
		if (!pt) throw new Error('no date editor')
		await page.mouse.click(pt.x, pt.y)
		// Only digits can be typed; the dashes are the unfilled positions. Leaving the day unknown means moving past it.
		await page.keyboard.press('Home')
		for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
		await page.keyboard.type('052023')
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
		await page.waitForTimeout(500)
		expect(await shownText(page, 'icure-text-field[schema="date"]')).toBe('--/05/2023')
		const values = await page.evaluate(() => JSON.stringify((window as any).getFormValues()))
		expect(values).toContain('20230500')
		expect(errors).toEqual([])
	})

	test('focusing and leaving a field holding a partial date flags nothing and keeps the value', async ({ page }) => {
		const errors = await init(page, [
			{ label: 'Typed', value: 20240300 },
			{ label: 'Seen', value: 20240300143000 },
		])
		const before = await storedDates(page)
		for (const schema of ['date', 'date-time']) {
			const pt = await editorPoint(page, schema)
			if (!pt) throw new Error(`no ${schema} editor`)
			await page.mouse.click(pt.x, pt.y)
			await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
			await page.waitForTimeout(400)
		}
		expect(await invalidShown(page)).toBe(false)
		expect(await storedDates(page)).toEqual(before)
		expect(errors).toEqual([])
	})

	test('leaving a field holding a short partial date keeps its stored form', async ({ page }) => {
		const errors = await init(page, [{ label: 'Typed', value: 2024 }])
		const before = await storedDates(page)
		const pt = await editorPoint(page, 'date')
		if (!pt) throw new Error('no date editor')
		await page.mouse.click(pt.x, pt.y)
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
		await page.waitForTimeout(400)
		expect(await storedDates(page)).toEqual(before)
		expect(Object.values(before).flat()).toEqual([2024])
		expect(errors).toEqual([])
	})
})
