import { Schema } from 'prosemirror-model'
import { getMarkdownSpec } from '../../src/components/icure-text-field/schema/markdown-schema'
import MarkdownIt from 'markdown-it'
import { defaultMarkdownSerializer, MarkdownParser } from 'prosemirror-markdown'
import { codesFromLinks, insertionFragment, serializeInlineMarkdown } from '../../src/components/icure-text-field/serialization'
import { preprocessEmptyNodes, SpacePreservingMarkdownParser } from '../../src/utils/markdown'

// Styled text fields store their value as inline markdown so em/strong/link marks survive the save round trip, and the
// codes of their links land in the value's `codes`.
describe('styled text serialization', () => {
	const pms = new Schema(
		getMarkdownSpec(
			'styled-text-with-codes',
			() => '',
			() => '#666666',
		),
	)
	const link = (href: string, title?: string) => pms.marks.link.create({ href, title: title ?? null })
	const doc = (...children: ReturnType<typeof pms.text>[]) => pms.node('paragraph', null, children)

	it('serializes plain text unchanged', () => {
		expect(serializeInlineMarkdown(doc(pms.text('douleur crise')))).toBe('douleur crise')
	})

	it('serializes a linked term as a markdown link with its title, followed by the plain text', () => {
		const d = doc(pms.text("douleur de l'épaule", [link('c-ICD://G40.3,c-BE-THESAURUS://10000534', "G40.3; douleur de l'épaule")]), pms.text('crise'))
		expect(serializeInlineMarkdown(d)).toBe(`[douleur de l'épaule](c-ICD://G40.3,c-BE-THESAURUS://10000534 "G40.3; douleur de l'épaule")crise`)
	})

	it('serializes strong and em marks', () => {
		const d = doc(pms.text('very ', []), pms.text('important', [pms.marks.strong.create()]), pms.text(' and ', []), pms.text('subtle', [pms.marks.em.create()]))
		expect(serializeInlineMarkdown(d)).toBe('very **important** and *subtle*')
	})

	it('escapes markdown-significant characters in plain text so they read back verbatim', () => {
		expect(serializeInlineMarkdown(doc(pms.text('a*b [c]')))).toBe('a\\*b \\[c\\]')
	})

	it('extracts one code per c- entry of every link, defaulting the version to 1', () => {
		const d = doc(pms.text('term', [link('c-ICD://G40.3,c-ICPC://N88,c-BE-THESAURUS://10000534')]), pms.text(' plain'))
		expect(codesFromLinks(d)).toEqual([
			{ id: 'ICD|G40.3|1', type: 'ICD', code: 'G40.3', version: '1', label: {} },
			{ id: 'ICPC|N88|1', type: 'ICPC', code: 'N88', version: '1', label: {} },
			{ id: 'BE-THESAURUS|10000534|1', type: 'BE-THESAURUS', code: '10000534', version: '1', label: {} },
		])
	})

	it('accepts a full type|code|version id as the code part', () => {
		expect(codesFromLinks(doc(pms.text('t', [link('c-FIXTURE://FIXTURE|A|1')])))).toEqual([{ id: 'FIXTURE|A|1', type: 'FIXTURE', code: 'A', version: '1', label: {} }])
	})

	it('ignores internal and external link entries and collapses duplicates', () => {
		const d = doc(pms.text('a', [link('c-ICD://I10,i-ICD://I10,x-web://example.org')]), pms.text(' b', [link('c-ICD://I10')]))
		expect(codesFromLinks(d).map((c) => c.id)).toEqual(['ICD|I10|1'])
	})

	it('returns no codes without links', () => {
		expect(codesFromLinks(doc(pms.text('plain')))).toEqual([])
		expect(codesFromLinks(undefined)).toEqual([])
	})
})

// A multi-line suggestion must survive the blur → markdown → re-parse round trip. A bare `\n` inside a text node is a
// markdown soft break and reads back as a space, so the insertion turns line breaks into hard_break nodes.
describe('multi-line insertion', () => {
	const pms = new Schema(
		getMarkdownSpec(
			'text-document',
			() => '',
			() => '#666666',
		),
	)
	const tokenizer = MarkdownIt('commonmark', { html: false })
	tokenizer.normalizeLink = (url: string) => url
	const parser = new SpacePreservingMarkdownParser(
		new MarkdownParser(pms, tokenizer, {
			paragraph: { block: 'paragraph' },
			hardbreak: { node: 'hard_break' },
			link: { mark: 'link', getAttrs: (tok) => ({ href: tok.attrGet('href'), title: tok.attrGet('title') || null }) },
		}),
	)
	const roundTrip = (insertion: string, marks: ReturnType<typeof pms.mark>[] = []) => {
		const doc = pms.node('doc', null, [pms.node('paragraph', null, insertionFragment(pms, insertion, marks))])
		const stored = defaultMarkdownSerializer.serialize(preprocessEmptyNodes(doc, pms))
		return parser.parse({ type: 'string', value: stored }) ?? pms.node('doc', null, [pms.node('paragraph')])
	}
	const lines = (doc: ReturnType<typeof roundTrip>) => {
		const out: string[] = []
		doc.forEach((p) => {
			let cur = ''
			p.forEach((n) => (n.type.name === 'hard_break' ? (out.push(cur), (cur = '')) : (cur += n.text)))
			out.push(cur)
		})
		return out
	}

	it('keeps single line breaks', () => {
		expect(lines(roundTrip('line1\nline2\nline3'))).toEqual(['line1', 'line2', 'line3'])
	})

	it('keeps consecutive line breaks and CRLF', () => {
		expect(lines(roundTrip('a\r\n\r\nb'))).toEqual(['a', '', 'b'])
	})

	// prosemirror-markdown writes no hard break at the very end of a paragraph, so a trailing return is still lost on
	// save: the separate end-of-value whitespace problem, not covered by this fix.
	it('drops a trailing line break on save', () => {
		expect(lines(roundTrip('a\nb\n'))).toEqual(['a', 'b'])
	})

	it('keeps the codes of a linked multi-line insertion', () => {
		const doc = roundTrip('a\nb', [pms.mark('link', { href: 'c-ICD://I10', title: null })])
		expect(lines(doc)).toEqual(['a', 'b'])
		expect(codesFromLinks(doc).map((c) => c.id)).toEqual(['ICD|I10|1'])
	})

	it('joins lines with a space when the schema has no hard_break', () => {
		const inline = new Schema(
			getMarkdownSpec(
				'styled-text',
				() => '',
				() => '#666666',
			),
		)
		expect(pms.node('paragraph', null, insertionFragment(pms, 'x')).textContent).toBe('x')
		expect(inline.node('paragraph', null, insertionFragment(inline, 'a\nb\n')).textContent).toBe('a b')
	})
})
