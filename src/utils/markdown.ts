import { MarkdownParser } from 'prosemirror-markdown'
import { Fragment, Node as ProsemirrorNode, Schema } from 'prosemirror-model'
import { PrimitiveType } from '../components/model'

export class SpacePreservingMarkdownParser {
	constructor(private mkdp: MarkdownParser) {}

	parse(primitiveValue: PrimitiveType): ProsemirrorNode | null {
		if (primitiveValue.type !== 'string') {
			return null
		}
		const value = primitiveValue.value
		const parsed = this.mkdp.parse(value)
		const node = parsed && stripLineEndMarkers(parsed)
		const trailingSpaces = value.match(/([ ]+)$/)?.[1]
		if (node && trailingSpaces) {
			const appendTextToLastTextChild = (node: ProsemirrorNode, text: string): ProsemirrorNode => {
				if (node.isText) {
					return (node as any).withText(node.text + text)
				}
				const lastChild = node.lastChild
				if (lastChild) {
					return node.copy(node.content.replaceChild(node.childCount - 1, appendTextToLastTextChild(lastChild, text)))
				}
				return node
			}

			return appendTextToLastTextChild(node, trailingSpaces)
		}
		return node
	}
}

export const preprocessEmptyNodes = (node: ProsemirrorNode, schema: Schema): ProsemirrorNode => {
	const content = node.content
	if (node.isText) {
		return (node as any).withText((node.text ?? '').replace(/^( +)/g, (x) => x.replace(/ /g, '\u00a0')))
	}
	if (node.isBlock && node.type.name === 'paragraph' && content.size === 0) {
		return node.copy(Fragment.fromArray([schema.text('\u00a0')]))
	}
	if (content.childCount === 0) {
		return node
	}
	let idx = 0
	const iterate = {
		next: () => {
			if (content.childCount === idx) return { value: content.child(idx - 1), done: true }
			return { value: content.child(idx++), done: false }
		},
		[Symbol.iterator]() {
			return this
		},
	}
	const originals = Array.from(iterate)
	const treated = originals.map((n) => preprocessEmptyNodes(n, schema))
	return node.copy(Fragment.fromArray(treated))
}

/**
 * Closes a paragraph whose trailing whitespace markdown would otherwise drop on reload. Invisible (U+2060 WORD JOINER)
 * and not whitespace, so markdown keeps it and everything before it; the parser strips it again.
 */
export const LINE_END_MARKER = '\u2060'

/**
 * Marks the textblocks whose trailing whitespace would not survive a markdown round trip: those ending with a
 * hard_break (the serializer writes none at the end of a paragraph), and those ending with spaces unless they end the
 * whole value (markdown trims them). The trailing spaces of the textblock ending the value are left unmarked:
 * SpacePreservingMarkdownParser already restores them, and values stored before the marker existed must re-save unchanged.
 */
export const markLineEndWhitespace = (doc: ProsemirrorNode, schema: Schema): ProsemirrorNode => {
	// A document without visible text stays unmarked, so it is still stored blank: emptiness checks trim the value, and
	// trim() does not remove the marker.
	if (!doc.textContent.trim()) return doc
	// The textblock that ends the value, if any: one followed by another block (a horizontal rule) does not.
	let lastTextblock: ProsemirrorNode | null = doc
	while (lastTextblock && !lastTextblock.isTextblock) lastTextblock = lastTextblock.lastChild
	const mark = (node: ProsemirrorNode): ProsemirrorNode => {
		if (node.isTextblock) {
			const last = node.lastChild
			const needsMarker = last?.type.name === 'hard_break' || (node !== lastTextblock && last?.isText && / $/.test(last.text ?? ''))
			return needsMarker ? node.copy(node.content.append(Fragment.from(schema.text(LINE_END_MARKER)))) : node
		}
		if (node.isLeaf) return node
		const children: ProsemirrorNode[] = []
		node.forEach((child) => children.push(mark(child)))
		return node.copy(Fragment.fromArray(children))
	}
	return mark(doc)
}

/** Removes the marker closing a textblock (see markLineEndWhitespace). A marker anywhere else is content and stays. */
const stripLineEndMarkers = (node: ProsemirrorNode): ProsemirrorNode => {
	if (node.isTextblock) {
		const last = node.lastChild
		if (!last?.isText || !last.text?.endsWith(LINE_END_MARKER)) return node
		const text = last.text.slice(0, -LINE_END_MARKER.length)
		const content = node.content.cut(0, node.content.size - last.nodeSize)
		return node.copy(text ? content.append(Fragment.from(last.type.schema.text(text, last.marks))) : content)
	}
	if (node.isLeaf) return node
	const children: ProsemirrorNode[] = []
	node.forEach((child) => children.push(stripLineEndMarkers(child)))
	return node.copy(Fragment.fromArray(children))
}
