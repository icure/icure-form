import { Node as ProsemirrorNode, Schema } from 'prosemirror-model'
import MarkdownIt from 'markdown-it'
import { defaultMarkdownSerializer, MarkdownParser } from 'prosemirror-markdown'
import { getMarkdownSpec } from '../../src/components/icure-text-field/schema/markdown-schema'
import { LINE_END_MARKER, markLineEndWhitespace, preprocessEmptyNodes, SpacePreservingMarkdownParser } from '../../src/utils/markdown'

// Whitespace at the end of a paragraph is trimmed by markdown on reload: trailing spaces of a paragraph followed by
// another one, and line breaks (hard_break) closing a paragraph, which the serializer does not even write. Where that
// whitespace would be lost, the stored value ends the paragraph with an invisible marker that the parser strips.
describe('line-end whitespace round trip', () => {
	const pms = new Schema(
		getMarkdownSpec(
			'text-document',
			() => '',
			() => '#666666',
		),
	)
	const parser = new SpacePreservingMarkdownParser(
		new MarkdownParser(pms, MarkdownIt('commonmark', { html: false }), {
			paragraph: { block: 'paragraph' },
			bullet_list: { block: 'bullet_list' },
			list_item: { block: 'list_item' },
			hardbreak: { node: 'hard_break' },
			hr: { node: 'horizontal_rule' },
			em: { mark: 'em' },
		}),
	)
	const serialize = (doc: ProsemirrorNode) => defaultMarkdownSerializer.serialize(markLineEndWhitespace(preprocessEmptyNodes(doc, pms), pms))
	const parse = (value: string) => parser.parse({ type: 'string', value }) as ProsemirrorNode
	const p = (...children: (string | 'BR')[]) =>
		pms.node(
			'paragraph',
			null,
			children.map((c) => (c === 'BR' ? pms.nodes.hard_break.create() : pms.text(c))),
		)
	const doc = (...paragraphs: ProsemirrorNode[]) => pms.node('doc', null, paragraphs)

	const expectRoundTrip = (d: ProsemirrorNode) => {
		const stored = serialize(d)
		expect(parse(stored).toJSON()).toEqual(d.toJSON())
		// Stable: saving what was loaded stores the same string again.
		expect(serialize(parse(stored))).toBe(stored)
		return stored
	}

	it('keeps trailing spaces of a paragraph followed by another one', () => {
		expect(expectRoundTrip(doc(p('abc  '), p('def')))).toBe(`abc  ${LINE_END_MARKER}\n\ndef`)
	})

	it('keeps a line break closing the last paragraph', () => {
		expect(expectRoundTrip(doc(p('abc', 'BR')))).toBe(`abc\\\n${LINE_END_MARKER}`)
	})

	it('keeps several line breaks closing a paragraph followed by another one', () => {
		expectRoundTrip(doc(p('abc', 'BR', 'BR'), p('def')))
	})

	it('keeps a space before a closing line break', () => {
		expectRoundTrip(doc(p('abc ', 'BR')))
	})

	it('keeps trailing whitespace inside a list item', () => {
		const li = (para: ProsemirrorNode) => pms.node('list_item', null, [para])
		expectRoundTrip(doc(pms.node('bullet_list', null, [li(p('one ')), li(p('two', 'BR'))])))
	})

	it('keeps a trailing space after emphasis in a paragraph followed by another one', () => {
		const d = doc(pms.node('paragraph', null, [pms.text('a '), pms.text('em', [pms.marks.em.create()]), pms.text('c  ')]), p('b'))
		expectRoundTrip(d)
	})

	it('keeps trailing spaces of a paragraph followed by a horizontal rule', () => {
		expectRoundTrip(doc(p('abc  '), pms.node('horizontal_rule')))
	})

	it('keeps a paragraph holding only a line break, last or not', () => {
		expectRoundTrip(doc(p('BR'), p('def')))
		expectRoundTrip(doc(p('abc'), p('BR')))
	})

	it('stores a document without visible text unmarked, so it stays blank', () => {
		expect(serialize(doc(p('BR')))).toBe('')
		expect(serialize(doc(p('  '), p('BR'))).trim()).toBe('')
	})

	it('stores values without line-end whitespace exactly as before', () => {
		expect(serialize(doc(p('abc'), p('def')))).toBe('abc\n\ndef')
		expect(serialize(doc(p('a', 'BR', 'b')))).toBe('a\\\nb')
		// Trailing spaces at the very end of the value were already preserved (by SpacePreservingMarkdownParser) and are
		// stored unmarked, so values saved before this change are re-saved unchanged.
		expect(expectRoundTrip(doc(p('abc'), p('def  ')))).toBe('abc\n\ndef  ')
	})

	it('reads a marker only at the end of a paragraph', () => {
		expect(parse(`a${LINE_END_MARKER}b`).textContent).toBe(`a${LINE_END_MARKER}b`)
	})
})
