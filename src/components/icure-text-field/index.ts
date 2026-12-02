// Import the LitElement base class and html helper function
//@ts-ignore
import { css, html, LitElement, nothing } from 'lit'
import { property, state } from 'lit/decorators.js'
import { EditorState, Plugin, TextSelection, Transaction } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { Fragment, Node as ProsemirrorNode, Schema, Slice } from 'prosemirror-model'
import { history, redo, undo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { baseKeymap, chainCommands, exitCode, joinDown, joinUp, setBlockType, toggleMark } from 'prosemirror-commands'
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list'

import { createSchemaSpec, SchemaSpec } from './schema'
import MarkdownIt from 'markdown-it'
import { defaultMarkdownSerializer, MarkdownParser, MarkdownSerializer } from 'prosemirror-markdown'
import { unwrapFrom, wrapInIfNeeded } from './prosemirror-commands'
import { SelectionCompanion } from './selection-companion'
import { SuggestionPalette } from './suggestion-palette'
import { hasMark } from './prosemirror-utils'

import { maskPlugin } from './plugin/mask-plugin'
import { hasContentClassPlugin } from './plugin/has-content-class-plugin'
import { regexpPlugin } from './plugin/regexp-plugin'
import { Field } from '../common'
import { Code, FieldMetadata, FieldValue, IcureTextFieldSchema, PrimitiveType, pteq, StringType } from '../model'
import { Suggestion, Version } from '../../generic'
import { suggestionInsertion } from '../../utils/suggestions'
import { generateLabels } from '../common/utils'

// @ts-ignore
import baseCss from '../common/styles/style.scss'

import { extractSingleValue, extractValues } from '../icure-form/fields/utils'
import { markLineEndWhitespace, preprocessEmptyNodes, SpacePreservingMarkdownParser } from '../../utils/markdown'
import { measureOnFocusHandler, measureTransactionMapper } from './schema/measure-schema'
import { formatFuzzyDate, formatFuzzyTime, sameFuzzyDate } from '../../utils/dates'
import { extractDatePrimitive, extractDateTimePrimitive, extractTimePrimitive, isInvalidDateTimeInput } from './primitive-extractors'
import { icureFormLogging } from '../../index'
import { resetPicto } from '../common/styles/paths'
import { codesFromLinks, insertionFragment, serializeInlineMarkdown } from './serialization'

// Defaults for the code/link presentation providers. Hosts rarely set them, and the form renderer binds
// `fg.options?.xxxProvider` — i.e. `undefined` — onto the property, which replaces the initialiser. The schema spec
// therefore falls back to these at call time instead of trusting the property (a link mark's toDOM would otherwise throw
// "contentProvider is not a function" the first time a suggestion is inserted).
const defaultCodeColorProvider = (): string => 'XI'
const defaultLinkColorProvider = (): string => 'cat1'
const defaultCodeContentProvider = (codes: { type: string; code: string }[]): string => codes.map((c) => c.code).join(',')

// Extend the LitElement base class
export class IcureTextField extends Field {
	@property() placeholder = ''
	@property() multiline: boolean | string = false
	@property() lines = 1
	@property() suggestionStopWords: Set<string> = new Set<string>()
	@property({ type: Boolean }) displayOwnerMenu = false
	@property({ type: Boolean }) suggestions = false
	@property({ type: Boolean }) links = false
	@property() linksProvider: (sug: Suggestion) => Promise<{ href: string; title: string } | undefined> = async () => undefined
	@property() suggestionProvider: (terms: string[]) => Promise<Suggestion[]> = async () => []
	@property() codeColorProvider: (type: string, code: string) => string = defaultCodeColorProvider
	@property() linkColorProvider: (type: string, code: string) => string = defaultLinkColorProvider
	@property() codeContentProvider: (codes: { type: string; code: string }[]) => string = defaultCodeContentProvider
	@property() schema: IcureTextFieldSchema = 'styled-text-with-codes'
	@property() actionListener?: (event: string, payload: unknown, domEvent?: Event) => void = undefined
	@property({ type: Boolean }) tokenDeleteButton = false
	// When true, clicks no longer interact with the editor: clicking an existing
	// token fires the host actionListener with `{ valueId, content }` (valueId is
	// the VersionedData key for that token, i.e. the service id in the iCure
	// bridge); clicking an empty area fires it with `undefined`. The host is then
	// responsible for mutating the form values and triggering a re-render.
	@property({ type: Boolean }) delegatedEdition = false
	@property() event?: string
	@property() readOnlyEvent?: string

	private schemaSpec?: SchemaSpec
	private editRequestPending = false
	private proseMirrorSchema?: Schema
	private parser?: SpacePreservingMarkdownParser | { parse: (value: PrimitiveType, id?: string, renderHash?: number) => ProsemirrorNode | undefined }
	private serializer: MarkdownSerializer | { serialize: (content: ProsemirrorNode) => string } = {
		serialize: (content: ProsemirrorNode) => content.textBetween(0, content.nodeSize - 2, ' '),
	}
	private primitiveTypeExtractor: (doc?: ProsemirrorNode) => PrimitiveType | undefined = () => undefined
	private primitiveTypesExtractor: (doc?: ProsemirrorNode) => [string, PrimitiveType][] = () => []
	private codesExtractor: (doc?: ProsemirrorNode) => Code[] = () => []

	@state() private view?: EditorView
	@state() private pasteWarning = false
	@state() private invalidValue = false
	/** Whether the validators reported errors at the last render; read by `editorAttributes`. */
	private hasValidationErrors = false

	/** Whether this field currently holds a non-empty date/time value that cannot be parsed. */
	public get hasInvalidValue(): boolean {
		return this.invalidValue
	}

	/**
	 * Force a synchronous commit of the current editor content without waiting for
	 * blur or the debounce. The card renderer calls this before advancing on Enter
	 * so an un-blurred date/time value's validity (and value) is reflected before
	 * the navigation gate is evaluated. Mirrors the editor's blur handler.
	 */
	public commitNow(): void {
		if (!this.view) return
		this.trToSave = undefined
		this.updateValue(this.view.state.tr)
	}

	private container?: HTMLElement
	private readonly windowListeners: [string, () => void][] = []
	private suggestionPalette?: SuggestionPalette
	private mouseCount = 0
	private trToSave?: Transaction = undefined
	private pasteWarningTimeout?: number = undefined

	constructor() {
		super()
	}

	_handleClickOutside(event: MouseEvent): void {
		const pm = this.shadowRoot?.querySelectorAll('.ProseMirror')[0] as HTMLDivElement
		if (!event.composedPath().includes(this)) {
			event.stopPropagation()
		} else if (pm && !event.composedPath().includes(pm)) {
			pm.focus()
		}
	}

	connectedCallback() {
		super.connectedCallback()
		const cmu = this.mouseUp.bind(this)
		const cmd = this.mouseDown.bind(this)

		document.addEventListener('click', this._handleClickOutside.bind(this))

		this.windowListeners.push(['mouseup', cmu], ['mousedown', cmd])
		window.addEventListener('mouseup', cmu)
		window.addEventListener('mousedown', cmd)
	}

	disconnectedCallback() {
		super.disconnectedCallback()

		document.removeEventListener('click', this._handleClickOutside.bind(this))

		this.windowListeners.forEach((wl) => window.removeEventListener(wl[0], wl[1]))
	}

	static get styles() {
		return [
			css`
				.unit::before {
					content: ' ';
				}
				.paste-warning {
					background-color: #fff3cd;
					border: 1px solid #ffc107;
					color: #856404;
					padding: 0.5rem;
					margin-top: 0.25rem;
					border-radius: 4px;
					font-size: 0.875rem;
					animation: fadeIn 0.3s ease-in;
				}
				@keyframes fadeIn {
					from {
						opacity: 0;
						transform: translateY(-10px);
					}
					to {
						opacity: 1;
						transform: translateY(0);
					}
				}
			`,
			baseCss,
		]
	}

	private updateValue(tr: Transaction) {
		if (this.schemaSpec?.multivalue) {
			const values = extractValues(this.valueProvider?.(), this.metadataProvider ?? (() => ({})))
			const valuesFromField = this.primitiveTypesExtractor?.(tr.doc) ?? []

			const unchangedIds: string[] = []
			const newAndModifiedValues: typeof valuesFromField = []
			valuesFromField.forEach(([tid, value]) => {
				const id = tid.length > 0 ? tid : undefined
				const oldValue = id && values.find(([vid, v]) => vid === id && pteq(this.contentForLanguage(v[0].value), value))
				const idPresent = newAndModifiedValues.some(([ttid]) => ttid === tid)
				if (!oldValue || idPresent) {
					newAndModifiedValues.push([idPresent ? '' : tid, value])
				} else {
					unchangedIds.push(tid)
				}
			})

			// Build the full list of operations (additions/modifications + deletions
			// for items no longer present) and run them one-by-one with a yield
			// between each. The host's `handleValueChanged` is rebound to the
			// freshly-mutated form-values-container on every re-render, so by
			// yielding we ensure each operation acts on the latest state instead
			// of all of them stomping the same snapshot — the previous synchronous
			// loop dropped every item except the last when several items were
			// added at once.
			type Op = { value: PrimitiveType | undefined; id: string | undefined }
			const operations: Op[] = newAndModifiedValues.map(([tid, value]) => ({
				value,
				id: tid.length > 0 && !unchangedIds.includes(tid) ? tid : undefined,
			}))
			values.filter(([vid]) => !valuesFromField.some(([vvid]) => vvid === vid)).forEach(([id]) => operations.push({ value: undefined, id }))

			const applyNext = (i: number) => {
				if (i >= operations.length) return
				const op = operations[i]
				this.handleValueChanged?.(
					this.label,
					this.contentKey(),
					op.value
						? {
								content: { [this.contentKey()]: op.value },
								codes: [],
						  }
						: undefined,
					op.id,
				)
				if (i + 1 < operations.length) {
					// Yield to the host so its Lit reactivity rebinds
					// `this.handleValueChanged` against the new bridge before the
					// next operation runs.
					setTimeout(() => applyNext(i + 1), 0)
				}
			}
			applyNext(0)
		} else {
			const [valueId, versions] = extractSingleValue(this.valueProvider?.())
			const value = keepStoredFormOfSameDate(this.primitiveTypeExtractor?.(tr.doc), this.contentForLanguage(versions?.[0]?.value))
			const invalid = this.updateInvalidValueState(tr.doc, value)
			// Invalid date/time input has no value to persist, but we must NOT clear the
			// stored value either: clearing rebuilds the editor from the (empty) stored
			// value on the next render and wipes the text the user is trying to correct
			// (and, in hosts that swap the container per change, resets this field's
			// invalid state so the warning vanishes). Leave the value untouched and let
			// the inline warning stand until the input becomes valid or is emptied.
			if (!invalid) {
				this.handleValueChanged?.(
					this.label,
					this.contentKey(),
					value
						? {
								content: { [this.contentKey()]: value },
								codes: this.codesExtractor?.(tr.doc) ?? [],
						  }
						: undefined,
					valueId,
				) && (this.selectedRevision = undefined)
			}
		}
	}

	override renderSync({ validationErrors }: { validationErrors: [FieldMetadata, string][] }) {
		const renderHash = Math.random()
		let metadata: FieldMetadata | undefined
		let rev: string | null | undefined
		let versions: Version<FieldValue>[] | undefined
		const validationError = validationErrors.length
		this.hasValidationErrors = !!validationError
		let valueForExistingLanguages: string[] | undefined = undefined

		if (icureFormLogging) {
			console.log(`Rendering text-field ${this.schema} ${this.label} [${this.displayedLabels}]`)
		}

		if (this.view) {
			let parsedDoc: ProsemirrorNode | undefined

			const data = this.valueProvider?.()
			if (icureFormLogging) {
				console.log(`Data for ${this.label} is ${JSON.stringify(data)}`)
			}

			if (this.schemaSpec?.multivalue) {
				const values = extractValues(data, this.metadataProvider ?? (() => ({})))
				parsedDoc =
					this.proseMirrorSchema?.topNodeType.createAndFill(
						{},
						values.map(([id, value]) => this.parser?.parse(this.contentForLanguage(value?.[0]?.value) ?? { type: 'string', value: '' }, id, renderHash)).filter((x) => !!x) as ProsemirrorNode[],
					) ?? undefined
			} else {
				let id
				;[id, versions] = extractSingleValue(data)
				const version = this.selectedRevision ? versions?.find((v) => v.revision === this.selectedRevision) : versions?.[0]
				const valueForLanguage = this.contentForLanguage(version?.value) ?? ''
				valueForExistingLanguages = Object.keys(version?.value?.content ?? {})

				parsedDoc = valueForLanguage ? this.parser?.parse(valueForLanguage) ?? undefined : undefined
				rev = version?.revision
				metadata = id && rev !== undefined ? this.metadataProvider?.(id, versions?.map((v) => v.revision) ?? [])?.[id]?.find((m) => m.revision === rev)?.value : undefined
			}

			// While the field holds invalid date/time input, keep the editor doc as the
			// user typed it: rebuilding from the (unstored, hence empty) value here would
			// wipe the text they are correcting and hide the inline warning.
			if (this.invalidValue) {
				// no-op: preserve the current editor doc
			} else if (parsedDoc) {
				const selection = this.view.state.selection
				const selAnchor = selection.$anchor.pos
				const selHead = selection.$head.pos
				const lastPos = this.schema === 'text-document' ? parsedDoc.content.size - 1 : parsedDoc.content.size

				if (lastPos < selAnchor || lastPos < selHead) {
					console.log(`Constraining selection to ${Math.min(selAnchor, lastPos)} - ${Math.min(selHead, lastPos)}`)
				}

				const newState = EditorState.create({
					schema: this.view.state.schema,
					doc: parsedDoc,
					plugins: this.view.state.plugins,
					selection: new TextSelection(parsedDoc.resolve(Math.min(selAnchor, lastPos)), parsedDoc.resolve(Math.min(selHead, lastPos))),
				})
				this.view.updateState(newState)
			} else {
				this.view.updateState(
					EditorState.create({
						schema: this.view.state.schema,
						doc: undefined,
						plugins: this.view.state.plugins,
						selection: undefined,
					}),
				)
			}
		}
		return html`
			<div id="root" class="${this.visible ? 'icure-text-field' : 'hidden'}" data-placeholder=${this.placeholder}>
				${this.displayedLabels ? generateLabels(this.displayedLabels, this.language(), this.translate ? this.translationProvider : undefined, this.labelId) : nothing}
				<div class="icure-input-metadata-container">
					<div class="icure-input ${validationError ? 'icure-input__validationError' : ''} ${this.displayMetadata && metadata ? 'icure-input__withMetadata' : ''}">
						<div id="editor" class="${this.schema}${this.tokenDeleteButton && (!this.readonly || this.delegatedEdition) ? ' with-token-delete' : ''}" style="min-height: var(--icure-editor-min-height, calc( ${
			this.lines
		}rem + 2px ))"></div>
						${
							!this.displayMetadata && this.defaultValueProvider
								? html`<button
										type="button"
										id="reset"
										class="reset-button"
										aria-label="${this.translationProvider?.(this.language(), 'Reset') ?? 'Reset'}"
										@click="${async () => await this.reset(renderHash)}"
								  >
										${resetPicto}
								  </button>`
								: nothing
						}
					</div>
						${
							this.displayMetadata && metadata
								? html`
										<div class="icure-metadata-container ${validationError ? 'icure-metadata-container__validationError' : ''}">
											<icure-metadata-buttons-bar
												.metadata="${metadata}"
												.revision="${rev}"
												.versions="${versions ?? []}"
												.valueId="${extractSingleValue(this.valueProvider?.())?.[0]}"
												.defaultLanguage="${this.defaultLanguage}"
												.selectedLanguage="${this.selectedLanguage}"
												.languages="${this.languages}"
												.handleReset="${() => this.reset(renderHash)}"
												.handleMetadataChanged="${this.handleMetadataChanged}"
												.handleLanguageSelected="${(iso: string) => (this.selectedLanguage = iso)}"
												.handleRevisionSelected="${(rev: string) => (this.selectedRevision = rev)}"
												.ownersProvider="${this.ownersProvider}"
												.translationProvider="${this.translationProvider}"
												.existingLanguages="${valueForExistingLanguages ?? undefined}"
											/>
										</div>
								  `
								: ''
						}
					</div>
					${this.pasteWarning ? html`<div class="paste-warning">⚠️ Invalid paste content. The pasted content could not be inserted into this field.</div>` : nothing}
					${this.invalidValue ? html`<div id="invalid-value-error" class="error invalid-value-error"><div>${this.invalidValueMessage()}</div></div>` : nothing}
					<div id="errors" class="error">${validationErrors.map(([, error]) => html`<div>${this.translationProvider?.(this.language(), error) ?? error}</div>`)}</div>
				</div>
			</div>
		`
	}

	private async reset(renderHash: number) {
		if (this.view) {
			const defaultValue = await this.defaultValueProvider?.()
			const contentForLanguage = defaultValue?.content?.[this.contentKey()] ?? defaultValue?.content?.[this.defaultLanguage] ?? defaultValue?.content?.['*']
			const newState = EditorState.create({
				schema: this.view.state.schema,
				doc:
					this.parser?.parse(
						contentForLanguage ?? {
							type: 'string',
							value: '',
						},
						undefined,
						renderHash,
					) ?? undefined,
				plugins: this.view.state.plugins,
				selection: undefined,
			})
			this.view.updateState(newState)
			// updateState bypasses dispatchTransaction, so persist the recomputed value (and its codes) explicitly
			this.trToSave = undefined
			if (!this.schemaSpec?.multivalue) {
				const [valueId] = extractSingleValue(this.valueProvider?.())
				this.handleValueChanged?.(
					this.label,
					this.contentKey(),
					contentForLanguage ? { content: { [this.contentKey()]: contentForLanguage }, codes: defaultValue?.codes ?? [] } : undefined,
					valueId,
				) && (this.selectedRevision = undefined)
			}
		}
	}

	mouseDown() {
		this.mouseCount++
	}

	mouseUp() {
		this.mouseCount = 0
		if (!this.view?.dom?.classList?.contains('ProseMirror-focused')) {
			this.view?.dom?.parentElement?.querySelectorAll('.companion')?.forEach((x) => {
				;(x as HTMLElement).style.display = 'none'
			})
		}
	}

	private showPasteWarning() {
		// Clear any existing timeout
		if (this.pasteWarningTimeout !== undefined) {
			window.clearTimeout(this.pasteWarningTimeout)
		}

		// Show the warning
		this.pasteWarning = true

		// Auto-hide after 3 seconds
		this.pasteWarningTimeout = window.setTimeout(() => {
			this.pasteWarning = false
			this.pasteWarningTimeout = undefined
		}, 3000)
	}

	firstUpdated() {
		// eslint-disable-next-line @typescript-eslint/no-this-alias
		const cmp = this
		const spec = (this.schemaSpec = createSchemaSpec(
			this.schema,
			(t, c, isC) => (isC ? (this.codeColorProvider ?? defaultCodeColorProvider)(t, c) : (this.linkColorProvider ?? defaultLinkColorProvider)(t, c)),
			(codes) => (this.codeContentProvider ?? defaultCodeContentProvider)(codes),
		))
		const pms: Schema = (this.proseMirrorSchema = new Schema(spec.proseMirror))

		const parser = this.makeParser(this.schema, pms)
		this.parser = parser
		const serializer = this.makeSerializer(this.schema, pms)
		this.serializer = serializer
		this.primitiveTypeExtractor = this.makePrimitiveExtractor(this.schema)
		this.primitiveTypesExtractor = (doc?: ProsemirrorNode) => spec.primitiveTypesExtractor?.(doc, { serialize: (n) => this.serializer.serialize(n) }) ?? []
		this.codesExtractor = this.makeCodesExtractor(this.schema)

		this.container = this.shadowRoot?.getElementById('editor') || undefined

		if (this.container) {
			const br = pms.nodes.hard_break
			const hard_break = chainCommands(exitCode, (state, dispatch) => {
				dispatch && dispatch(state.tr.replaceSelectionWith(br.create()).scrollIntoView())
				return true
			})

			const replaceRangeWithSuggestion = async (from: number, to: number, sug: Suggestion) => {
				if (!cmp.view) return undefined
				// What gets inserted is the suggestion's `insertion` in the language of the stored text, not the label the palette
				// displayed. A suggestion that resolves to nothing in that language inserts nothing rather than text in another one.
				const insertion = suggestionInsertion(sug, this.textLanguage())
				if (!insertion) return undefined
				// Linked text when a links provider yields a link and the schema has the mark; the plain text otherwise.
				const link = this.linksProvider ? await this.linksProvider(sug) : undefined
				const marks = link && pms.marks['link'] ? [pms.mark('link', link)] : []
				return cmp.view.state.tr.replaceWith(from, to, insertionFragment(pms, insertion, marks))
			}

			const headingsKeymap = keymap(
				[1, 2, 3, 4, 5, 6].reduce((acc, idx) => {
					return Object.assign(acc, { [`Mod-ctrl-${idx}`]: setBlockType(pms.nodes.heading, { level: '' + idx }) })
				}, {}),
			)

			//Currently take the first piece of data if it is available
			this.view = new EditorView(this.container, {
				state: EditorState.create({
					doc: undefined,
					schema: this.proseMirrorSchema,
					plugins: [
						history(),
						this.links
							? new Plugin({
									view(editorView) {
										return new SelectionCompanion(editorView, () => cmp.mouseCount > 0)
									},
							  })
							: null,
						this.suggestions
							? new Plugin({
									view(editorView) {
										return (cmp.suggestionPalette = new SuggestionPalette(
											pms,
											editorView,
											(terms: string[]) => cmp.suggestionProvider(terms),
											() => cmp.suggestionStopWords,
											() => cmp.language(),
											undefined,
											replaceRangeWithSuggestion,
										))
									},
							  })
							: null,
						this.suggestions
							? keymap({
									Tab: () => {
										return (cmp.suggestionPalette && this.view && cmp.suggestionPalette.focusOrInsert(this.view, replaceRangeWithSuggestion)) || false
									},
									ArrowUp: () => {
										return (cmp.suggestionPalette && cmp.suggestionPalette.arrowUp()) || false
									},
									ArrowDown: () => {
										return (cmp.suggestionPalette && cmp.suggestionPalette.arrowDown()) || false
									},
									// Tree keys: consumed only while the palette has focus, so the editor keeps its caret movement otherwise.
									ArrowRight: () => {
										return (cmp.suggestionPalette && cmp.suggestionPalette.arrowRight()) || false
									},
									ArrowLeft: () => {
										return (cmp.suggestionPalette && cmp.suggestionPalette.arrowLeft()) || false
									},
									Enter: () => {
										return (cmp.suggestionPalette && this.view && cmp.suggestionPalette.insert(this.view, replaceRangeWithSuggestion)) || false
									},
							  })
							: null,
						keymap({ 'Mod-z': undo, 'Mod-Shift-z': redo }),
						keymap(
							Object.assign(
								{},
								pms.marks.strong ? { 'Mod-b': toggleMark(pms.marks.strong) } : {},
								pms.marks.em ? { 'Mod-i': toggleMark(pms.marks.em) } : {},
								pms.nodes.paragraph ? { 'Alt-ArrowUp': joinUp } : {},
								pms.nodes.paragraph ? { 'Alt-ArrowDown': joinDown } : {},
								pms.nodes.paragraph ? { 'Alt-Enter': hard_break } : {},
								pms.nodes.paragraph ? { 'Shift-Enter': hard_break } : {},
								pms.nodes.ordered_list ? { 'Shift-ctrl-1': wrapInList(pms.nodes.ordered_list) } : {},
								pms.nodes.bullet_list ? { 'Shift-ctrl-*': wrapInList(pms.nodes.bullet_list) } : {},
								pms.nodes.blockquote ? { 'Shift-ctrl-w': wrapInIfNeeded(pms.nodes.blockquote) } : {},
								pms.nodes.blockquote ? { 'Shift-ctrl-u': unwrapFrom(pms.nodes.blockquote) } : {},
								pms.nodes.paragraph ? { 'Mod-ctrl-0': setBlockType(pms.nodes.paragraph) } : {},
								pms.nodes.paragraph ? { 'Shift-ctrl-0': setBlockType(pms.nodes.paragraph) } : {},
								pms.nodes.list_item ? { Enter: splitListItem(pms.nodes.list_item) } : {},
								pms.nodes.ordered_list || pms.nodes.bullet_list ? { 'Mod-(': liftListItem(pms.nodes.list_item) } : {},
								pms.nodes.ordered_list || pms.nodes.bullet_list ? { 'Mod-[': liftListItem(pms.nodes.list_item) } : {},
								pms.nodes.ordered_list || pms.nodes.bullet_list ? { 'Mod-)': sinkListItem(pms.nodes.list_item) } : {},
								pms.nodes.ordered_list || pms.nodes.bullet_list ? { 'Mod-]': sinkListItem(pms.nodes.list_item) } : {},
							),
						),
						pms.nodes.heading ? headingsKeymap : null,
						maskPlugin(),
						regexpPlugin(),
						hasContentClassPlugin(this.shadowRoot || undefined),
						new Plugin({
							props: {
								transformPasted(slice) {
									let ok = true

									slice.content.forEach((node) => {
										if (!pms.nodes[node.type.name]) {
											ok = false
										}
									})

									const newSlice = ok
										? slice
										: !!pms.nodes.paragraph
										? new Slice(
												Fragment.fromArray(
													slice.content
														.textBetween(0, slice.content.size, ' ')
														.split('\n')
														.map((line) => pms.nodes.paragraph.create({}, [pms.text(line)])),
												),
												0,
												0,
										  )
										: new Slice(Fragment.fromArray([pms.text(slice.content.textBetween(0, slice.content.size, ' ').split('\n').join(' '))]), 0, 0)

									try {
										const parsed = parser.parse({ type: 'string', value: newSlice?.content?.content.map((n) => serializer.serialize(n)).join('') })
										if (!parsed) {
											cmp.showPasteWarning()
											return new Slice(Fragment.fromArray([]), 0, 0)
										}
										return newSlice
									} catch (e) {
										//Invalid paste content
										cmp.showPasteWarning()
										return new Slice(Fragment.fromArray([]), 0, 0)
									}
								},
							},
						}),
						// Constrained schemas have a fixed paragraph child structure
						// (`date time`, `decimal unit?`, `date`, `time`, `decimal`).
						// The base keymap's Enter binding goes through `splitBlock`,
						// which would duplicate the current child node (e.g. produce
						// `<date, time, time>` or `<decimal, unit, unit>`) and the
						// next transaction throws "Invalid content for node
						// paragraph". Enter has no useful meaning in a single-line
						// typed primitive, so swallow it before baseKeymap runs.
						['date', 'time', 'date-time', 'decimal', 'measure'].includes(this.schema) ? keymap({ Enter: () => true }) : null,
						keymap(baseKeymap),
					]
						.filter((x) => !!x)
						.map((x) => x as Plugin),
				}),
				handleDOMEvents: {
					blur: (view) => {
						this.trToSave = undefined
						this.updateValue(view.state.tr)
						// Focus moved to another field: the palette would otherwise linger until the next transaction.
						this.suggestionPalette?.hide()
					},
					focus: (view, event) => {
						this.schema === 'measure' && measureOnFocusHandler(view)
						this.invokeFieldEditRequest(view, event)
					},
					mousedown: (_view, event) => {
						// In delegated-edition mode — and on a readonly field that opted in
						// with readOnlyEvent — the editor must stay inert: swallow mousedown
						// so it never gains focus or a text selection. The accompanying
						// click handler fires the host actionListener. Readonly fields
						// without readOnlyEvent keep normal selection behavior.
						if ((this.delegatedEdition || (this.readonly && this.readOnlyEvent != null)) && this.actionListener) {
							event.preventDefault()
							return true
						}
						return false
					},
					click: (view, event) => {
						if (this.schema.includes('tokens-list')) {
							const el = event.target as HTMLElement
							// Delegated edition: a click on an existing token fires the host
							// actionListener with that token's identity, a click anywhere
							// else fires it with no payload. A click on the delete cross is
							// excluded here so it falls through to the delete branch below —
							// this lets delete and delegated edition coexist on one field.
							if ((this.delegatedEdition || (this.readonly && this.readOnlyEvent != null)) && this.actionListener && !(this.tokenDeleteButton && el?.closest?.('.token-delete'))) {
								const node = el?.closest?.('.token') ? this.resolveTokenNodeAt(view, event) : undefined
								this.actionListener(this.delegatedEdition ? this.event ?? 'edit' : this.readOnlyEvent ?? 'view', node ? { valueId: node.attrs?.id, content: node.textContent } : undefined, event)
								return
							}
							if (this.tokenDeleteButton && el?.closest?.('.token-delete')) {
								const pos = view.posAtCoords({ left: event.x, top: event.y })
								if (pos?.pos !== undefined) {
									const rp = view.state.tr.doc.resolve(pos.pos)
									this.view?.dispatch(view.state.tr.deleteRange(rp.before(), rp.after()))
									// Persist the removal immediately. dispatchTransaction only
									// flushes after a 10s debounce (or on blur); a readonly /
									// delegated-edition editor never blurs, so without this the
									// deletion would not reach the form values. Clearing trToSave
									// stops the scheduled timeout from firing a redundant update.
									if (this.view) {
										this.trToSave = undefined
										this.updateValue(this.view.state.tr)
									}
								}
								return
							}
							if (el?.classList.contains('token') && this.schemaSpec?.onEditRequest) {
								const node = this.resolveTokenNodeAt(view, event)
								void this.schemaSpec.onEditRequest({
									trigger: 'token-click',
									tokenId: node?.attrs?.id,
									tokenContent: node?.textContent,
									label: this.label,
									language: this.language(),
									schema: this.schema,
									readonly: this.readonly,
									actionListener: this.actionListener,
									domEvent: event,
								})
							}
						}
					},
				},
				dispatchTransaction: (tro) => {
					const tr = this.schema === 'measure' ? measureTransactionMapper(tro) : tro
					this.view && this.view.updateState(this.view.state.apply(tr))
					if (this.view && tr.doc != tr.before && this.handleValueChanged) {
						this.trToSave = tr
						setTimeout(() => {
							// eslint-disable-next-line max-len
							if (this.trToSave === tr) {
								this.updateValue(tr)
							}
						}, 10000)
					}
				},
				editable: () => {
					return !this.readonly
				},
				attributes: () => this.editorAttributes(),
			})
		}
	}

	/**
	 * ARIA attributes of the contenteditable root, re-evaluated by ProseMirror on every state update (each render
	 * updates the state). Absent keys rather than `undefined` values: ProseMirror would stringify those. The ids
	 * referenced are in this component's shadow root, as are the elements they point to.
	 */
	private editorAttributes(): Record<string, string> {
		const describedBy = [this.invalidValue ? 'invalid-value-error' : undefined, this.hasValidationErrors ? 'errors' : undefined].filter((id) => !!id).join(' ')
		return {
			role: 'textbox',
			...(this.multiline === true || this.multiline === 'true' ? { 'aria-multiline': 'true' } : {}),
			...(this.displayedLabels && Object.keys(this.displayedLabels).length ? { 'aria-labelledby': this.labelId } : {}),
			...(this.required ? { 'aria-required': 'true' } : {}),
			...(describedBy ? { 'aria-invalid': 'true', 'aria-describedby': describedBy } : {}),
			...(this.readonly ? { 'aria-readonly': 'true' } : {}),
			...(this.placeholder ? { 'aria-placeholder': this.placeholder } : {}),
		}
	}

	private makeParser(schemaName: string, pms: Schema) {
		const tokenizer = MarkdownIt('commonmark', { html: false })
		// Keep link destinations verbatim: markdown-it would otherwise percent-encode the `|` of the code ids that
		// `c-<type>://<id>` hrefs carry, breaking the codes extracted from the links after a save round trip.
		tokenizer.normalizeLink = (url: string) => url
		return schemaName.includes('tokens-list')
			? {
					parse: (value: PrimitiveType, id?: string, renderHash?: number) => {
						return pms.node('token', { id, renderHash }, value.value ? [pms.text((value as StringType).value)] : [])
					},
			  }
			: schemaName.includes('items-list')
			? {
					parse: (value: PrimitiveType, id?: string, renderHash?: number) => {
						return pms.node('item', { id, renderHash }, value.value ? [pms.text((value as StringType).value)] : [])
					},
			  }
			: schemaName === 'date'
			? {
					parse: (value: PrimitiveType) => {
						if (value?.type === 'datetime' || value?.type === 'timestamp') {
							// Both hold a fuzzy date (or, for a timestamp, possibly epoch milliseconds), shown in the
							// `dd/MM/yyyy` order of the mask; a Partial date shows its unknown parts as dashes.
							return pms.node('paragraph', {}, [pms.node('date', {}, [pms.text(formatFuzzyDate(value.value) || ' ')])])
						}
						return undefined
					},
			  }
			: schemaName === 'time'
			? {
					parse: (value: PrimitiveType) => {
						const time =
							value.type === 'number'
								? pms.node('paragraph', {}, [
										pms.node(
											'time',
											{},
											value
												? [pms.text(('00' + Math.floor(value.value / 10000)).slice(-2) + ':' + ('00' + Math.floor((value.value / 100) % 100)).slice(-2) + ':' + ('00' + (value.value % 100)).slice(-2))]
												: [],
										),
								  ])
								: value.type === 'datetime'
								? pms.node('paragraph', {}, [
										pms.node(
											'time',
											{},
											value
												? [pms.text(('00' + Math.floor(value.value / 10000)).slice(-2) + ':' + ('00' + Math.floor((value.value / 100) % 100)).slice(-2) + ':' + ('00' + (value.value % 100)).slice(-2))]
												: [],
										),
								  ])
								: undefined
						console.log(`Parsing time ${value.value} to: ${time}`)
						return time
					},
			  }
			: schemaName === 'measure'
			? {
					parse: (value: PrimitiveType) => {
						if (value.type !== 'measure') {
							return undefined
						}

						const decimal =
							value.value !== undefined
								? value.value.toFixed(this.styleOptions?.decimalPlaces || this.styleOptions?.decimalPlaces?.toString() === '0' ? parseInt(this.styleOptions.decimalPlaces.toString()) : 2)
								: ''
						const unit = value.unit

						return pms.node(
							'paragraph',
							{},
							[pms.node('decimal', {}, decimal && decimal.length ? [pms.text(decimal)] : [])].concat(unit && unit.length ? [pms.node('unit', {}, [pms.text(unit)])] : []),
						)
					},
			  }
			: schemaName === 'decimal'
			? {
					parse: (value: PrimitiveType) => {
						return value.type === 'number'
							? pms.node('paragraph', {}, [
									pms.node('decimal', {}, [
										pms.text(value.value.toFixed(this.styleOptions?.decimalPlaces || this.styleOptions?.decimalPlaces?.toString() === '0' ? parseInt(this.styleOptions.decimalPlaces.toString()) : 2)),
									]),
							  ])
							: undefined
					},
			  }
			: schemaName === 'date-time'
			? {
					parse: (value: PrimitiveType) => {
						if (value.type !== 'datetime') {
							return undefined
						}
						// Mirror the extractor: the field masks (`dd/MM/yyyy`, `HH:mm:ss`), in local time.
						const date = formatFuzzyDate(value.value)
						const time = formatFuzzyTime(value.value)

						return pms.node('paragraph', {}, [
							pms.node('date', {}, date && date.length ? [pms.text(date)] : [pms.text(' ')]),
							pms.node('time', {}, time && time.length ? [pms.text(time)] : [pms.text(' ')]),
						])
					},
			  }
			: schemaName === 'text-document'
			? new SpacePreservingMarkdownParser(
					new MarkdownParser(pms, tokenizer, {
						blockquote: { block: 'blockquote' },
						paragraph: { block: 'paragraph' },
						list_item: { block: 'list_item' },
						bullet_list: { block: 'bullet_list' },
						ordered_list: { block: 'ordered_list', getAttrs: (tok) => ({ order: +(tok.attrGet('start') || 1) }) },
						heading: { block: 'heading', getAttrs: (tok) => ({ level: +tok.tag.slice(1) }) },
						hr: { node: 'horizontal_rule' },
						image: {
							node: 'image',
							getAttrs: (tok) => ({
								src: tok.attrGet('src'),
								title: tok.attrGet('title') || null,
								alt: (tok.children || [])[0]?.content || null,
							}),
						},
						hardbreak: { node: 'hard_break' },
						hard_break: { node: 'hard_break' },

						em: hasMark(pms.spec.marks, 'em') ? { mark: 'em' } : { ignore: true },
						strong: hasMark(pms.spec.marks, 'strong') ? { mark: 'strong' } : { ignore: true },
						link: hasMark(pms.spec.marks, 'link')
							? {
									mark: 'link',
									getAttrs: (tok) => ({
										href: tok.attrGet('href'),
										title: tok.attrGet('title') || null,
									}),
							  }
							: { ignore: true },
					}),
			  )
			: new SpacePreservingMarkdownParser(
					new MarkdownParser(
						pms,
						{
							parse: (src: string, env: unknown): unknown[] => {
								return tokenizer.parse(src, env).filter((t) => ['inline', 'em', 'strong', 'link'].some((typ) => t.type.startsWith(typ)))
							},
						} as MarkdownIt,
						{
							em: hasMark(pms.spec.marks, 'em') ? { mark: 'em' } : { ignore: true },
							strong: hasMark(pms.spec.marks, 'strong') ? { mark: 'strong' } : { ignore: true },
							link: hasMark(pms.spec.marks, 'link')
								? {
										mark: 'link',
										getAttrs: (tok) => ({
											href: tok.attrGet('href'),
											title: tok.attrGet('title') || null,
										}),
								  }
								: { ignore: true },
						},
					),
			  )
	}

	private makeSerializer(schemaName: string, pms: Schema) {
		if (schemaName === 'text-document') {
			return { serialize: (content: ProsemirrorNode) => defaultMarkdownSerializer.serialize(markLineEndWhitespace(preprocessEmptyNodes(content, pms), pms)) }
		}
		// Paragraph-topped schemas that carry marks: store them as inline markdown, which is what the parser reads back.
		// Plain textBetween dropped styling and links at every save, so an inserted suggestion lost its link on blur.
		if (schemaName === 'styled-text' || schemaName === 'text-with-codes' || schemaName === 'styled-text-with-codes') {
			return { serialize: (content: ProsemirrorNode) => serializeInlineMarkdown(content) }
		}
		return { serialize: (content: ProsemirrorNode) => content.textBetween(0, content.nodeSize - 2, ' ') }
	}

	private makeCodesExtractor(schemaName: string): (doc?: ProsemirrorNode) => Code[] {
		return schemaName === 'measure'
			? (doc?: ProsemirrorNode) => {
					const unit = (doc?.childCount ?? 0) > 1 ? doc?.child(1)?.textContent : undefined
					return unit ? [{ id: `CD-UNIT|${unit}|1`, label: { [this.selectedLanguage ?? this.defaultLanguage ?? 'en']: unit } }] : []
			  }
			: schemaName === 'text-with-codes' || schemaName === 'styled-text-with-codes' || schemaName === 'text-document'
			? // The codes of the links carried by the text (inserted suggestions), so the stored value names what was coded.
			  (doc?: ProsemirrorNode) => codesFromLinks(doc)
			: () => []
	}

	private updateInvalidValueState(doc: ProsemirrorNode, value: PrimitiveType | undefined): boolean {
		const invalid = isInvalidDateTimeInput(this.schema, doc?.firstChild?.textContent, doc?.lastChild?.textContent, value)
		if (invalid !== this.invalidValue) {
			this.invalidValue = invalid
			this.dispatchEvent(new CustomEvent('field-validity-changed', { bubbles: true, composed: true, detail: { label: this.label, invalid } }))
		}
		return invalid
	}

	private invalidValueMessage(): string {
		const messages: Record<string, string> = { date: 'Invalid date', time: 'Invalid time', 'date-time': 'Invalid date and time' }
		const msg = messages[this.schema] ?? 'Invalid value'
		return this.translationProvider?.(this.language(), msg) ?? msg
	}

	private makePrimitiveExtractor(schemaName: string): (doc?: ProsemirrorNode) => PrimitiveType | undefined {
		return schemaName === 'date'
			? (doc?: ProsemirrorNode) => extractDatePrimitive(doc?.firstChild?.textContent)
			: schemaName === 'time'
			? (doc?: ProsemirrorNode) => extractTimePrimitive(doc?.firstChild?.textContent)
			: schemaName === 'measure'
			? (doc?: ProsemirrorNode) => ({
					type: 'measure',
					value: (() => {
						if (doc?.firstChild?.textContent?.length) {
							const parsed = parseFloat(doc.firstChild.textContent.replaceAll(',', '.'))
							return isNaN(parsed) ? undefined : parsed
						} else {
							return undefined
						}
					})(),
					unit: (doc?.childCount ?? 0) > 1 ? doc?.child(1)?.textContent : undefined,
			  })
			: schemaName === 'decimal'
			? (doc?: ProsemirrorNode) => (doc?.firstChild?.textContent?.length ? { type: 'number', value: parseFloat(doc.firstChild.textContent.replace(/,/g, '.')) } : undefined)
			: schemaName === 'date-time'
			? (doc?: ProsemirrorNode) => extractDateTimePrimitive(doc?.firstChild?.textContent, doc?.lastChild?.textContent)
			: (doc?: ProsemirrorNode) => (doc ? { type: 'string', value: this.serializer.serialize(doc) } : undefined)
	}

	// Resolve the top-level `token` node under the click coordinates. We use
	// resolve(pos).node(1) rather than doc.nodeAt(pos): for a position inside the
	// token's text, nodeAt returns the text node (no `id` attr), whereas node(1)
	// returns the token child of `doc` that carries the VersionedData key.
	private resolveTokenNodeAt(view: EditorView, event: MouseEvent): ProsemirrorNode | undefined {
		const pos = view.posAtCoords({ left: event.x, top: event.y })
		if (pos?.pos === undefined) return undefined
		const rp = view.state.doc.resolve(pos.pos)
		return rp.depth >= 1 ? rp.node(1) : undefined
	}

	private invokeFieldEditRequest(view: EditorView, domEvent?: FocusEvent) {
		const onReq = this.schemaSpec?.onEditRequest
		if (!onReq || this.editRequestPending) return
		this.editRequestPending = true
		void onReq({
			trigger: 'field-edit',
			label: this.label,
			language: this.language(),
			schema: this.schema,
			readonly: this.readonly,
			actionListener: this.actionListener,
			domEvent,
		}).then((handled) => {
			this.editRequestPending = false
			if (handled) (view.dom as HTMLElement).blur()
		})
	}
}

// Register the new element with the browser.
export class MetadataButtonBarWrapper extends LitElement {
	@property() id: string
	@property() rerender: string
	@state() private selectedRevision?: string

	render() {
		const parent = (this.shadowRoot?.host?.closest('div#root')?.parentNode as ShadowRoot)?.host as IcureTextField
		if (!parent || !this.id || !parent.displayMetadata) {
			return
		}

		const data = parent.valueProvider?.() ?? {}
		const versions = data[this.id]

		const version = this.selectedRevision ? versions?.find((v) => v.revision === this.selectedRevision) : versions?.[0]

		const rev = version?.revision
		const metadata = this.id && rev !== undefined ? parent.metadataProvider?.(this.id, versions?.map((v) => v.revision) ?? [])?.[this.id]?.find((m) => m.revision === rev)?.value : undefined

		const op = (terms: string[], ids?: string[], specialties?: string[]) => {
			return parent.ownersProvider(terms, ids, specialties)
		}

		return html`<icure-metadata-buttons-bar .metadata="${metadata}" .revision="${rev}" .versions="${versions}" .valueId="${extractSingleValue(parent.valueProvider?.())?.[0]}"
		.defaultLanguage="${parent.defaultLanguage}" .selectedLanguage="${parent.selectedLanguage}" .languages="${parent.languages}" .handleMetadataChanged="${parent.handleMetadataChanged}"
		.handleLanguageSelected="${(iso: string) => (parent.selectedLanguage = iso)}" .handleRevisionSelected="${(rev: string) => (parent.selectedRevision = rev)}" .ownersProvider="${op}"
		.translationProvider="${parent.translationProvider}" style="white-space: nowrap; padding-top: 1px" " />`
	}
}

/**
 * The stored value when the field reads back the same date in another form: a Partial date stored as `2024` displays
 * as `--/--/2024`, which reads back as `20240000`. Saving that would add a version on a mere focus and blur.
 */
const keepStoredFormOfSameDate = (read: PrimitiveType | undefined, stored: PrimitiveType | undefined): PrimitiveType | undefined =>
	read?.type === 'datetime' && stored?.type === 'datetime' && read.value !== stored.value && sameFuzzyDate(read.value, stored.value) ? stored : read
