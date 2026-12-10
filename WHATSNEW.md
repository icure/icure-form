# What's New

This file summarises the user-facing features introduced in each version of `@icure/form`, with short usage notes. The most recent version is at the top. For the full reference, see [README.md](./README.md).

---

## 3.11.1 (2026-12-10)

### Partial dates

A date known only to the year or to the month, stored as `2024` or `20240000`, `202403` or `20240300`, used to throw "Invalid time value" or show as 01/01/1970. It now shows with dashes for the unknown parts (`--/--/2024`, `--/03/2024`) in the date picker, the date and date-time fields and the value-date tooltip, and can be typed back in that form. Formulas see the first day of the period as a `Date`, and the dashed form as text. A short stored form is kept when the field is focused and left, instead of being re-saved padded.

### Text fields keep their line breaks and closing spaces

- A multi-line suggestion inserted into a text field showed its line breaks, but collapsed to a single line once the field lost focus. Its lines are now separated by hard line breaks, as Shift-Enter inserts; in a field that does not allow line breaks they are joined with a space, so the field looks the same before and after leaving it.
- Spaces at the end of a paragraph followed by another one, and a line break closing a paragraph, were lost on save. They are now kept: the stored value closes such a paragraph with an invisible U+2060 character, removed again when it is read. Values without such whitespace are stored exactly as before, so existing values re-save unchanged.

### Dependencies

Dependabot security alerts fixed, and all prosemirror packages updated.

---

## 3.11.0 (2026-11-21)

### The condensed renderer: a read-only review as text

`<icure-form renderer="condensed">` (and `condensed:tab`) shows a filled form for review: the `form` layout, always read-only, with no field frame or input background, multi-line fields as tall as their text and tightened spacing. A host skin that redraws the fields reads the `--icure-input-*`, `--icure-editor-min-height`, `--icure-label-min-height` and `--icure-dropdown-arrow-display` custom properties to stay frameless there. The `form` and `card` renderers are unchanged.

See [Read-only review: the condensed renderer](./README.md#read-only-review-the-condensed-renderer).

---

## 3.10.0 (2026-11-03)

### Formulas run in QuickJS

Formulas (`computedProperties`, validators, default values) used to run in the page itself, through `new Function` and a `with (sandbox)` block. They now run in [QuickJS](https://bellard.org/quickjs/) compiled to WebAssembly, isolated from the page:

- a formula only sees what the sandbox and `interpreterContext` give it, and values are copied in and out;
- a runaway formula is stopped after 2 s of continuous synchronous work (30 s for an async one), and memory is capped at 64 MB.

Every formula of the sample and specialty forms gives the same result and dependencies as before.

The WebAssembly ships as a separate file, `emscripten-module.wasm` (about 500 KB, 230 KB compressed), fetched the first time a formula runs. Webpack 5, rspack and Vite include it in the build without configuration; with esbuild or another bundler that does not handle `new URL(…, import.meta.url)`, copy it next to the bundle. A Content-Security-Policy must allow `'wasm-unsafe-eval'` in `script-src`.

### Choosing the formula engine

The third argument of `BridgedFormValuesContainer` now also takes an engine name:

```typescript
new BridgedFormValuesContainer(responsible, contactFormValuesContainer, 'quickjs' /* or 'insecure', or a function */, contact, …)
```

- `'quickjs'`: the isolated engine above, shared by every container on the page.
- `'insecure'`: the previous engine, in the page's own realm, without WebAssembly. It is **not** a security boundary: a formula can still reach the page through a function's constructor, modify the page's built-in prototypes, or freeze the page with an endless loop. The escapes that could be closed are: a formula can no longer close the `with` block and run outside it, and `this` is the sandbox rather than the global object. A trailing `// comment` no longer breaks a formula, compiled formulas are now cached, and evaluations no longer leak memory.
- a function `(formula, sandbox) => Promise<value>`, as before. `makeInterpreter()` and `makeInsecureInterpreter()` build private instances, released with `dispose()`.

See [Formula engine](./README.md#formula-engine).

### Group alignment: `styleOptions.alignItems`

Checkboxes and buttons sit at the bottom of their cell, to line up with input boxes beside them. A group's `styleOptions.alignItems` (`start`, `center`, `end`, `stretch`) overrides that for all its children:

```yaml
      - group: line
        borderless: true
        styleOptions:
          alignItems: start
        fields: […]
```

### Clinical score samples

Four new demo forms compute cardiovascular and fracture risk scores: SCORE2 (`15-score2.yaml`), Framingham (`16-framingham.yaml`), AGLA (`17-agla.yaml`) and FRAX (`18-frax.yaml`).

---

## 3.9.0 (2026-10-23)

### Content language: `contentLanguage` on `<icure-form>`

Fields used the form's `language` for two jobs: the language of labels and options, and the key of the content they read and write. The new `contentLanguage` property separates them: it sets the key of the content that fields display and save, while `language` keeps driving labels and options. `'*'` is supported, for content shared by every language:

```html
<icure-form language="nl" contentLanguage="*"></icure-form>
```

When `contentLanguage` is not set, fields use `language`, as before. A code picked in a dropdown or in the suggestion palette is turned into text in `contentLanguage`, or in `language` when `contentLanguage` is `'*'`. `languageFallback` applies on top of it. Values computed by formulas are still saved in the language of the `formValuesContainer`, so build it with the same language as `contentLanguage`.

### Erasing obsolete languages: `clearOtherLanguagesOnModify`

Saving a value used to add or replace one language and keep the others, so a value edited in Dutch kept its now obsolete French text. With `clearOtherLanguagesOnModify`, a save keeps only the saved key and erases the content held under every other one, `'*'` included. Re-saving an unchanged value erases them too, and emptying the field removes the value.

```html
<icure-form language="nl" clearOtherLanguagesOnModify></icure-form>
```

Both properties also apply to schema fields, whose drawing is read and saved under `contentLanguage`, and to the card renderer: its cards, its review page, and the values it saves.

For custom `FormValuesContainer` implementations, `setValue` takes a new optional last argument, `options?: SetValueOptions` (`{ clearOtherLanguages?: boolean }`), and `handleValueChangedProvider` passes it through. See [the renderer](./README.md#the-renderer).

---

## 3.8.0 (2026-10-21)

### Language fallback: `languageFallback` on `<icure-form>`

A form filled in one language and reopened in another used to show empty text, dropdown and radio/checkbox fields, because each field read only the content stored for the current language. The new `languageFallback` property of `<icure-form>` lets a field show the content of another language instead:

```html
<icure-form language="nl" languageFallback="fr"></icure-form>
```

- `false` (default): no fallback; the behaviour is unchanged.
- `true` or `'*'`: any language that has content.
- a language iso code, e.g. `'fr'`: that language only.

Content stored under the `'*'` key matches every language, so it is always shown, with or without the property; text fields used to leave text stored only under `'*'` empty. The setting only concerns text: numbers, measures, dates, booleans and code selections read the same in any language, and always fall back. Edits are written to the current language only, and the content of the other languages is kept. The card renderer follows the setting too, in its cards and on its review page. See [the renderer](./README.md#the-renderer).

---

## 3.7.0 (2026-10-17)

### Schema fields: drawing over a stencil

Forms had no way to hold a clinical schema, the drawing a practitioner makes over a body outline, a face or a cervix to locate a lesion. Legacy layouts carried them as `TKSchema` editors with no equivalent here, and an unknown `schema-field` type silently became a text field.

The new `schema-field` type is a freehand drawing over a background image, the **stencil**. It is built for tablets (pen pressure, palm rejection, one finger draws and two never do) and works with a mouse. The toolbar offers a pen, a highlighter, an eraser, a palette, stroke widths, undo/redo, clear, and a stencil selector. Each stroke is one `setValue`, so history, revisions and read-only review work as for any field.

```yaml
- field: Schéma
  type: schema-field
  shortLabel: Schéma visage
  span: 24
  stencils: [face]
  colors: ['#1a1a1a', '#d32f2f', '#1976d2', '#388e3c']
  strokeWidths: [2, 4, 8]
```

The images belong to the host, which resolves stencil ids through the new `stencilProvider` property of `<icure-form>`. icure-form ships none. A stencil that can't be resolved leaves a working blank canvas.

The value is a new primitive, `{ type: 'schema', value: SchemaDrawing }`: a versioned vector drawing whose strokes are delta-encoded, typically under 20 KB. The iCure bridge stores it as UTF-8 JSON in the service content's `binaryValue`. The model entry point exports DOM-free helpers for printing and PDFs: `parseSchemaDrawing`, `schemaDrawingToSvg`, `encodeStroke` and `decodeStroke`.

See [Schema fields](./README.md#schema-fields).

### Named radio and checkbox groups

Radio buttons now sit in a `radiogroup` and checkboxes in a `group`, both named by the field's label. A required radio group carries `aria-required`, and a failing validator sets `aria-invalid` and points `aria-describedby` at the errors. A checkbox with no text of its own, such as one with no options, is named after the field; it previously had no accessible name. See [Accessibility](./README.md#accessibility).

### Bug fixes

- The reset button of a field with a `defaultValue` now recomputes the default and saves it, with its codes. It used to blank the field and save nothing.

---

## 3.6.0 (2026-10-07)

### Accessibility: fields expose a role and an accessible name

Field editors were invisible to assistive technology: the ProseMirror editor behind text, measure, number and date fields had no `role`, and nothing linked it to its `<label>`. Every field now exposes a role and the name of its label, so screen readers announce it and `getByRole('textbox', { name: 'Weight' })` finds it.

- Text, measure, number, date-time, time, token and items-list fields are a `textbox`, `aria-readonly` when readonly.
- The date-only field is a `combobox` whose popup is the calendar `dialog`. Enter, Space or Alt+↓ open it; Escape closes it; picking a day closes it and gives the focus back.
- A field whose validators fail is `aria-invalid`, and its error messages describe it.
- Icon-only buttons (reset, metadata bar, dropdown and calendar triggers) carry an `aria-label`. It goes through the form's translations when they define `Reset`, `Author`, `Value date`, `Version`, `Language`, `Show options` or `Choose date`.

A new `required` field property drives `aria-required`. It is declarative only: keep a validator to enforce it.

```yaml
- field: fullName
  type: text-field
  shortLabel: Full name
  required: true
  validators:
    - validation: |
        return validate.notBlank(self, 'fullName')
      message: Please enter the patient's full name.
```

`required` can also be computed through `computedProperties.required`. See [Accessibility](./README.md#accessibility).

### Compact sections

A section can set `compact: true` to render its grid without vertical margin or padding on its fields and with a row pitch at least halved. It's meant for dense layouts such as several rows of checkboxes. A group can now set `hideTitle` to keep its border but drop its heading. See [Section](./README.md#section).

### Layout fixes

The renderer and themes handle larger form corpora better:
- `dropdown-field` is parsed as a dropdown
- side labels lay out correctly
- checkbox columns align, and long labels are ellipsed
- fields on one row get the same height
- subform sections show their titles
- action buttons align with checkboxes

---

## 3.5.0 (2026-09-16)

### Suggestions: a multilingual `insertion`, separate from the label

A `Suggestion` now carries two localized maps instead of one map and one monolingual string. `label` is what the user reads — the palette row, the dropdown option — and the new `insertion` is what the choice produces: the text that replaces the typed words in a text field, or the value a dropdown stores. A provider that wants both to be the same fills `label` alone; `insertion` falls back to it. This is what lets a palette row read *Predominantly allergic asthma* while the record receives *J45.0*, and it lets what gets inserted be translated, which the old monolingual `text` could not.

Both maps accept the key `'*'`, which matches any language, with an exact language key always winning over it. It is for content with no translation to give — a person's name, a bare code number — which previously had to be repeated under every language, or smuggled through `text`:

```ts
// an ICD term: shown by name, inserted as a code, in any language
{ id: 'ICD|J45.0|10', code: 'J45.0', terms: ['allergic'], label: { en: 'Predominantly allergic asthma', fr: 'Asthme allergique' }, insertion: { '*': 'J45.0' } }
// an owner: one name, every language
{ id: 'owner-7', terms: [], label: { '*': 'Dr Smith' } }
```

`Suggestion.text` is deprecated but still works, so no provider has to change: it is read as a fallback for both roles, and `optionsProvider`, `suggestionProvider`, `ownersProvider` and `linksProvider` all keep their signatures. One behaviour does change with it — the **owner picker** now reads its names from `label` rather than `text`, so an `ownersProvider` that fills only `text` still works, but `label: { '*': name }` is the shape to move to. A label with no entry for the current language falls back to `'*'`, then to `text`, then to any other language it holds, then to the id; an insertion is stricter and never falls back to another language, because its result is written into the record. See [Label, insertion, and the `'*'` language](./README.md#label-insertion-and-the--language).

---

## 3.4.0 (2026-09-11)

### `suggestionProvider` and `linksProvider` on `<icure-form>`

The suggestion palette's providers are host-level properties of `<icure-form>`, like `optionsProvider`, instead of functions the host had to set on each parsed field's `options`. `suggestionProvider(terms, codifications)` receives the field's `codifications`; `linksProvider(sug)` builds the link carried by an inserted suggestion. Fields opt in by declaring `codifications`, or with the field flags `suggestions: true` (palette) and `links: true` (links); fields declaring neither are unchanged. Functions set on a field's `options` keep precedence, so existing hosts are unaffected. Token and items-list fields receive both providers too. `codeColorProvider(type, code)` joins them as a host-level property colouring the codes shown in those fields (a field's `options.codeColorProvider` still wins).

```html
<icure-form .form="${form}" .suggestionProvider="${(terms, codifications) => search(terms, codifications)}" .linksProvider="${(sug) => ({ href: `c-ICD://${sug.code}`, title: sug.label.en })}"></icure-form>
```

Selecting a suggestion when no links provider applies (or it returns nothing) inserts the suggestion's plain text; previously nothing was inserted. See [Hierarchical suggestions](./README.md#hierarchical-suggestions).

### Hierarchical suggestions

Suggestion providers can now return a tree. `Suggestion` gains `children` (the node's children, to any depth, returned together with the node) and `matched` (whether the node itself matched the search; absent means matched). The dropdown popover and the text-field suggestion palette render the tree with a chevron in front of each node that has children, open the branches that lead to a match, hide the non-matching siblings behind a "… N more" row, and let the user pick any node — a chapter, a code or a term. Selecting a node stores exactly what a flat selection stores. Providers returning flat lists behave as before.

```json
[
	{
		"id": "ICD|J45|10", "text": "J45 Asthma", "terms": [], "label": { "en": "J45 Asthma" }, "matched": false,
		"children": [
			{ "id": "ICD|J45.0|10", "text": "Predominantly allergic asthma", "terms": ["allergic"], "label": { "en": "Predominantly allergic asthma" }, "matched": true },
			{ "id": "ICD|J45.1|10", "text": "Nonallergic asthma", "terms": [], "label": { "en": "Nonallergic asthma" }, "matched": false }
		]
	}
]
```

The provider owns matching: it marks what matched, returns roots that have a match in their subtree, and returns every node with its full child list. The library never compares labels to the search. In the palette, Tab focuses the list, ↑/↓ move, → expands, ← collapses or moves to the parent, Enter inserts (or reveals a "N more" row); rows and chevrons are also clickable. See [Hierarchical suggestions](./README.md#hierarchical-suggestions).

### Suggestion palette: hides on blur, ignores already-coded words

Two palette defects surfaced with hierarchical suggestions in the demo. The palette no longer lingers after the editor loses focus: it hides on blur, and a palette re-created when the field rebuilds its editor state (for instance after the blur that saves the value) no longer opens under an unfocused editor. And the palette's query now starts after the last linked (already coded) word of the paragraph instead of spanning the whole paragraph, so typing right after an inserted suggestion searches the new word only — previously `douleur de l'épaule` + `crise` produced the query `l'épaulecrise` and no results.

### Styled text fields keep their marks and record their codes

`styled-text`, `text-with-codes` and `styled-text-with-codes` fields now store their value as inline markdown, so bold, italic and links survive a save — previously they were stored as plain text and an inserted suggestion lost its link as soon as the field lost focus. The value's `codes` now lists the codes named by the text's links (one per `c-<type>://<code>` href entry; version `1` unless the entry carries a full `type|code|version` id), for these schemas and `text-document`. The plain `text` schema is unchanged. Hosts that read the raw `content` string of a styled field will now see markdown — the same markdown the field's parser has always accepted.

### Suggestion palette sizing

The palette is now as wide as its field (never narrower than 300px) and aligned on the field's left edge, instead of a 380px-max box anchored at the caret. It is at least 300px tall, never taller than 80% of the viewport, and scrolls, keeping the focused row in view as ↑/↓ move; rows that do not fit on one line are ellipsed, the full text showing on hover.

### Palette insertion works in form-rendered text fields

Two defects made inserting a palette suggestion impossible in a text field rendered by `<icure-form>`: the renderer bound the field's undefined code/link presentation providers over the component defaults, so the link mark failed to render, and the palette queried the provider before any word was typed. Both are fixed; the text field now falls back to its default providers. A suggestion returned without `terms` now replaces the query terms (an unmatched ancestor replaces the same range as its first matched descendant) instead of computing an empty range.

### Demo

Sample 12 shows both surfaces on an ICD-10 chapter → code → BE-THESAURUS term tree, and the demo's ICD-10 chapter table now matches real code ranges (its regexes used en-dashes, so every code fell into chapter XXII).

### Hide empty fields in read-only forms

Read-only forms can now hide fields, groups, subform instances and (in the `form` renderer) sections that hold no answer, so a review or summary view isn't dominated by blank boxes. Set `hideEmptyFields` on `<icure-form>` alongside `readonly`; it has no effect otherwise, and the `card` renderer ignores it.

```html
<icure-form .form="${this.form}" .readonly="${true}" .hideEmptyFields="${true}" .formValuesContainer="${this.formValuesContainer}"></icure-form>
```

A group with no surviving fields disappears together with its title; a subform with no surviving instances disappears together with its heading. In `form:tab`, every tab always stays — an inactive section is never evaluated, so an all-empty active tab simply shows an empty page. See [Read-only review: hiding empty fields](./README.md#read-only-review-hiding-empty-fields).

As part of this work, `<icure-form>` now also re-renders as soon as `readonly` changes on its own. Previously, toggling `readonly` on a mounted form did not refresh the render until some other prop changed too, so hosts worked around it by re-assigning `formValuesContainer` to force propagation; that workaround is no longer needed.

### `alwaysVisible` on fields, groups, subforms and sections

Form authors can exempt a specific field, group, subform or section from `hideEmptyFields` by marking it `alwaysVisible`. An exempt empty field renders as a blank read-only box; an exempt container with no surviving content renders its title only. It never overrides `roles` or computed `hidden`.

```yaml
- field: allergies
  type: token-field
  alwaysVisible: true
```

On `Field`, `Group` and `Subform`, `alwaysVisible` can also be computed, just like `hidden`:

```yaml
computedProperties:
  alwaysVisible: "return self['flagged-for-review']?.some((item) => item?.codes.some(code => code.id === 'yes'))"
```

---

## 3.3.0 (2026-07-23)

### Invalid date, time and date-time values are flagged and blocked

Typing an unparseable value into a `date`, `time`, or `date-time` field no longer throws `RangeError: Invalid time value`. Instead the field keeps the text you typed, shows an inline warning, and — in the card renderer — disables **Continue** (and the Enter key) until the value is corrected or cleared. Empty fields still pass; only non-empty, unparseable input blocks.

### Dropdowns no longer add scrollbars in the card renderer

The dropdown options menu is now promoted to the browser top layer, so opening a long or wide dropdown inside a card no longer grows a horizontal or vertical scrollbar on the card. This matches the behaviour the date picker already had.

### `<icure-form>` is sizable and renderers fill its height

The host `<icure-form>` element now lays out as a block and its renderers stretch to the height you give it (e.g. via `min-height`), so the card renderer fills the available space instead of collapsing to its content.

---

## 2.2.6 (2026-07-16)

### `readOnlyEvent`: clicks on readonly fields notify the host

Text and token fields can now opt into click notifications while readonly: set the new `readOnlyEvent` property and clicking the readonly field fires the host `actionListener` with that name, letting the host open a viewer for values that cannot be edited in place. The mousedown of an opted-in field is swallowed, mirroring delegated edition, so it never gains focus or a selection. Readonly fields without `readOnlyEvent` keep the previous inert behavior (text remains selectable).

The payload follows the delegated-edition convention: a click on an existing token passes `{ valueId, content }`, a click anywhere else passes `undefined`.

A `delegatedEdition` token field that is also readonly fires `readOnlyEvent` instead of `event` (or nothing when `readOnlyEvent` is unset) — the host can distinguish "edit this value" from "just show it":

```yaml
- field: allergies
  type: token-field
  delegatedEdition: true
  event: edit-allergies         # fired while the field is editable
  readOnlyEvent: view-allergies # fired while the field is readonly
```

See [Read-only fields and `readOnlyEvent`](./README.md#read-only-fields-and-readonlyevent) in the README.

---

## 2.2.2 (2026-06-15)

### `computedProperties` and `readonly` on action buttons

Action buttons (`type: action`) now honour `computedProperties` and `readonly`, just like regular fields. Previously these were dropped when the form was parsed.

- `computedProperties.hidden` can show/hide a button reactively from a formula.
- `readonly: true` (or `computedProperties.readonly`) renders the button **disabled**: it is greyed out and clicking it no longer fires the host `actionListener`.

```yaml
- field: Pay
  type: action
  event: pay
  computedProperties:
    hidden: |
      const a = parseContent(amount[0]?.content)
      return a == null || a <= 0   # hidden until Amount is positive

- field: Check
  type: action
  event: check
  computedProperties:
    readonly: |
      const a = parseContent(amount[0]?.content)
      return a == null || a < 100  # disabled until Amount reaches 100

- field: Disabled
  type: action
  event: noop
  readonly: true                   # rendered disabled (non-clickable)
```

The formula returns `true` when the property should apply (truthy ⇒ hidden / readonly).

See the live `01-components-gallery` (disabled button) and `02-formulas` (hidable + conditionally-disabled buttons) samples in the demo app (`yarn start`).

### Fixed: `computedProperties.readonly` now actually applies

`computedProperties.readonly` was silently ignored on **every** field — the renderer negated the `compute()` result wrapper (always truthy) instead of its `.value`, so the formula never took effect. It now unwraps `.value`, so a formula returning `true` correctly makes the field (or button) readonly.

---

## 2.2.0 (2026-06-03)

This release makes form editing *configurable*: token fields can delegate their edition to the host, individual tokens can be deleted, and the originating DOM event is forwarded to handlers. Under the hood, each text schema now owns a self-contained `SchemaSpec`.

### Delegated edition for token fields

A token field can now hand its edition over to the host instead of editing inline. Set `delegatedEdition: true` and give the field an `event`; clicks then fire the host `actionListener` rather than opening the inline editor.

The payload identifies what was clicked:

- an **existing token** → `{ valueId, content }` (`valueId` is the value's id — the service id in the iCure bridge), so you can edit that exact value in place;
- an **empty area** → `undefined`, i.e. "add a new token".

```yaml
- field: allergies
  type: token-field
  multiline: true
  delegatedEdition: true
  event: edit-allergies
```

```typescript
const actionListener = (event: string, payload: unknown) => {
  if (event !== 'edit-allergies') return
  const clicked = payload as { valueId?: string; content?: string } | undefined
  if (clicked?.valueId) {
    // edit the clicked token in place — pass its existing value id
    fvc.setValue('allergies', language, { content: { [language]: { type: 'string', value: edit(clicked.content) } }, codes: [] }, clicked.valueId)
  } else {
    // empty-area click — append a new token (id omitted ⇒ new value)
    fvc.setValue('allergies', language, { content: { [language]: { type: 'string', value: next() } }, codes: [] })
  }
}
```

> Always write the token content under the language the form is rendered in — writing it under another language stores text the editor never displays and the token renders empty.

See the live `11-delegated-edition` sample in the demo app (`yarn start`).

### Deletable tokens (`tokenDeleteButton`)

Tokens in a `tokens-list` field can now show an individual delete cross. Set `tokenDeleteButton: true`; clicking a token's cross removes just that token.

```yaml
- field: allergies
  type: token-field
  multiline: true
  tokenDeleteButton: true
```

This combines with `delegatedEdition`: the delete cross removes its token directly, while clicking the token body still delegates the edition to the host.

The delete cross is hidden when the field is `readonly`, so tokens cannot be removed in read-only forms. (It still shows under `delegatedEdition`, which keeps the inner editor read-only by design.)

### Originating DOM event forwarded to `actionListener`

The `actionListener` signature gained an optional third argument:

```typescript
(event: string, payload: unknown, domEvent?: Event) => void
```

`domEvent` is the DOM event that triggered the action (usually the click's `MouseEvent`), letting handlers read modifier keys / cursor position or call `preventDefault()`. Existing two-argument handlers keep working unchanged.

### `text-field` schema override

A `text-field` can now declare any text schema directly via its `schema` property (e.g. `schema: items-list`), instead of relying solely on the `multiline` → `text-document` / single-line → `styled-text-with-codes` fallback. This lets a plain `text-field` reach multivalue schemas without switching its `type`.

```yaml
- field: notes
  type: text-field
  schema: items-list
```

### Programmatic edit-request hook (`onEditRequest`)

For fully custom editors, each schema's `SchemaSpec` exposes an optional `onEditRequest(ctx) => Promise<boolean>` hook. It fires on a token click or when a field gains edit focus, receiving an `EditRequestContext` (trigger, token id/content, label, language, schema, the `actionListener`, and the originating `domEvent`). Resolve `true` to signal the host handled the edition (the inline editor is suppressed), `false` to fall through to default inline editing. `delegatedEdition` is the declarative shortcut for the common token-field case; `onEditRequest` is the lower-level escape hatch. See [README ▸ Custom field editors](./README.md#custom-field-editors-the-edit-request-hook).

### Tooling: reorganised demo app & e2e suite

The demo application (`app/`) was reorganised into numbered, feature-focused samples (`app/samples/NN-*.yaml`) and gained a Playwright end-to-end suite (`app/e2e/`), runnable with `yarn test:e2e:app`. Several form rendering bugs surfaced by the suite were fixed along the way.
