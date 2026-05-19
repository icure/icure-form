# iCure Form System

## Description

This is a form system for the iCure project. It is a web framework that allows users to create forms, fill them out, and view the results. The system is built using Lit framework to make it as light as possible and easy to integrate in any higher level framework.

## How to use

```bash
yarn add @icure/form
```

```javascript
import '@icure/form';
```

Inside your JS file import a theme:

```javascript
import '@icure/form/themes/icure-blue';
```

and add the following tag:

```html
<icure-form
	.form="${this.form}"
	labelPosition="top"
	renderer="form"
	language="en"
	.formValuesContainer="${this.formValuesContainer}"
	.optionsProvider="${this.optionsProvider}"
	.translationProvider="${this.translationProvider}"
	.revisionsFilter="${this.revisionsFilter}"
	.ownersProvider="${this.ownersProvider}"
	.actionListener="${this.actionListener}"
></icure-form>
```

The revisions filter can for example filter on label and tags:

```typescript
const revistionsFilter = (field: Field, id: string, history: Version<FieldMetadata>[]):string[] => history
		.filter((fmd) => (field.tags?.length ? field.tags.every((t) => fmd?.value?.tags?.some((tt) => tt.id === t)) : fmd?.value?.label === field.label()))
		.map((fmd) => fmd.revision)
		.filter((r) => r !== undefined) as string[] //null is used as a new revision indicator
```

or just on label

```typescript
const revistionsFilter = (field: Field, id: string, history: Version<FieldMetadata>[]):string[] => 
	history.filter((fmd) => fmd?.value?.label === field.label()).map((fmd) => fmd.revision).filter((r) => r !== undefined) as string[] //null is used as a new revision indicator
```


## Data model

### Form

The Form class represents an entire form, encapsulating its metadata and structure, including sections and fields. It provides methods to parse form data from JSON and to serialize form instances back into JSON format.

#### Properties

- form: string - The title of the form.
- sections: Section[] - An array of sections that the form comprises.
- id: string - An optional identifier for the form.
- description: string - An optional description of the form.
- keywords: string[] - Optional keywords associated with the form.
- codifications: Codification[] - Optional codifications for the form.
- translations: TranslationTable[] - Optional translations for the form.

### Section

The Section class represents a section within a form. A section groups related fields together and can have its own metadata such as a title, description, and keywords.

#### Properties

- section: string - The title of the section.
- fields: (Field | Group | Subform)[] - An array of fields, sub-forms and groups contained within the section.
- description: string - An optional description of the section.
- keywords: string[] - Optional keywords associated with the section.
- roles: string[] - Optional list of viewer roles that may see this section. When omitted, the section is visible to every role. When set, the section is hidden unless the form's `role` matches one of the listed values. An empty array hides the section for everyone. See [Role-based visibility](#role-based-visibility).
- alwaysVisible: boolean - Optional property that exempts the section from `hideEmptyFields` when it has no surviving content. Static only (no `computedProperties.alwaysVisible` on Section). Does not override `roles` or computed `hidden`. See [Read-only review: hiding empty fields](#read-only-review-hiding-empty-fields).
- compact: boolean - Optional. When true, the section's grid is rendered with the `compact` CSS class: no vertical margin or padding on its fields and a row pitch at least halved. Meant for dense layouts such as several rows of checkboxes.

### Field

The Field class represents a generic field within a form. It is designed to be extended by specific field types, each providing additional properties and behaviors.

#### Properties

- field: string - The label/identifier of the field. This is the name used to reference the field in formulas and computed properties.
- type: FieldType - The type of the field. See [Implementations](#implementations) for valid type strings.
- shortLabel: string - An optional short label for the field.
- grows: boolean - Optional property indicating if the field can grow vertically.
- schema: IcureTextFieldSchema - Optional ProseMirror schema variant for text fields (e.g., `'styled-text-with-codes'`, `'text-document'`, `'tokens-list'`, `'date'`, `'measure'`, etc.).
- span: number - Optional property indicating the column span of the field (out of a 24-column grid). Defaults to 6.
- rowSpan: number - Optional property indicating the row span of the field. Defaults to 1.
- tags: string[] - Optional tags associated with the field.
- codifications: string[] - Optional codifications for the field. On a text, token or items-list field they also opt the field in to the host `suggestionProvider` / `linksProvider` (see [Hierarchical suggestions](#hierarchical-suggestions)).
- suggestions: boolean - Optional. Opts a text, token or items-list field in to the host `suggestionProvider` without declaring `codifications`.
- links: boolean - Optional. Opts a text, token or items-list field in to the host `linksProvider` without declaring `codifications`.
- readonly: boolean - Optional property indicating if the field is read-only.
- required: boolean - Optional. Exposes the field as required to assistive technology (`aria-required`). Purely declarative: pair it with a validator, such as `validate.notBlank`, to enforce it. Can be computed via `computedProperties.required`. See [Accessibility](#accessibility).
- options: Record<string,unknown> - Optional field options.
- labels: Labels - Optional labels for the field. Labels is `Partial<Record<'top' | 'left' | 'right' | 'bottom' | 'float' | 'add' | 'remove', string>>`.
- value: string - Optional value of the field.
- unit: string - Optional unit of the field (used by measure fields).
- multiline: boolean - Optional property indicating if a text field supports multiple lines.
- computedProperties: Record<string, string> - Optional computed properties for the field, any property of the field can be computed. A computed property will replace the value provided independently.
- validators: Validator[] - Optional validators for the field. See [Validators](#validators).
- translate: boolean - Optional property indicating if the field supports translation. Defaults to true.
- now: boolean - Optional property for date/time picker fields. When true, the field defaults to the current date/time.
- sortOptions: SortOptions - Optional sorting configuration for choice fields (dropdown, radio-button, checkbox). See [SortOptions](#sortoptions).
- hasOther: boolean - Optional property for radio button fields. When true, an "other" free-text option is shown.
- event: string - Optional event name for action/button fields, and for token fields with `delegatedEdition` enabled. See [Action events and delegated edition](#action-events-and-delegated-edition).
- payload: unknown - Optional payload for action/button fields.
- tokenDeleteButton: boolean - Optional property for token fields (`tokens-list` schemas). When `true`, each token shows a small delete cross that removes it on click. See [Token fields](#token-fields).
- delegatedEdition: boolean - Optional property for token fields. When `true`, clicks no longer open the inline editor — they fire the host `actionListener` with this field's `event` name, delegating the edition to the host. See [Action events and delegated edition](#action-events-and-delegated-edition).
- readOnlyEvent: string - Optional event name fired to the host `actionListener` when a **readonly** text or token field is clicked. When unset, readonly fields stay inert. See [Read-only fields and `readOnlyEvent`](#read-only-fields-and-readonlyevent).
- width: number - Optional fixed width of the field in pixels.
- styleOptions: { width: number, direction: string, span: number, rows: number, alignItems: string } - Optional style options for the field.
- roles: string[] - Optional list of viewer roles that may see this field. Same semantics as `Section.roles`. Also available on `Group` and `Subform`. See [Role-based visibility](#role-based-visibility).
- stencils: (string | InlineStencil)[] - Schema fields only. The stencils (background images) the field can be drawn on: ids the host resolves through `stencilProvider`, or inline `{ id, label?, src, width, height }` objects. See [Schema fields](#schema-fields).
- defaultStencil: string - Schema fields only. The stencil a new drawing starts on. Defaults to the first of `stencils`; with none, the field is a blank canvas.
- colors: string[] - Schema fields only. The `#rrggbb` palette offered to the clinician; the first is the default.
- strokeWidths: number[] - Schema fields only. The stroke widths offered, in stencil pixels; the first is the default.
- alwaysVisible: boolean - Optional property that exempts the field from `hideEmptyFields` when it holds no answer; it then renders as a blank read-only box. Also available on `Group` and `Subform`, where it exempts a container with no surviving content. Can be computed via `computedProperties.alwaysVisible`. Does not override `roles` or computed `hidden`. See [Read-only review: hiding empty fields](#read-only-review-hiding-empty-fields).

#### Implementations

The Field class has several specific implementations, each tailored to handle different types of input within a form. Here are the possible implementations:

| Class          | Type string        | Description                                                                                                                                    |
|----------------|--------------------|------------------------------------------------------------------------------------------------------------------------------------------------|
| TextField      | `text-field`       | A very flexible field that allows the user to input a single line of text or to provide a fully customizable text editor with styling options. |
| TokenField     | `token-field`      | A field that allows the user to handle a tokenized list of items.                                                                              |
| ItemsListField | `items-list-field` | A field that allows the user to handle a list of items.                                                                                        |
| DatePicker     | `date-picker`      | A field that allows the user to input a date (date pickers are supported).                                                                     |
| TimePicker     | `time-picker`      | A field that allows the user to input a time (time pickers are supported).                                                                     |
| DateTimePicker | `date-time-picker` | A field that allows the user to input a date and time (date-time pickers are supported).                                                       |
| NumberField    | `number-field`     | A field that allows the user to input a number.                                                                                                |
| MeasureField   | `measure-field`    | A field that allows the user to input a number with a unit.                                                                                    |
| DropdownField  | `dropdown`         | A field that allows the user to select an option from a dropdown list.                                                                         |
| RadioButton    | `radio-button`     | A field that allows the user to select an option from a list of radio buttons.                                                                 |
| CheckBox       | `checkbox`         | A field that allows the user to select one or more options from a list of checkboxes.                                                          |
| Label          | `label`            | A static label/text element.                                                                                                                   |
| Button         | `action`           | A button that can trigger events with an optional payload.                                                                                     |
| SchemaField    | `schema-field`     | A clinical schema: a freehand drawing over a background image (a stencil). See [Schema fields](#schema-fields).                                |

Note: When a type string is not recognized during parsing, it defaults to TextField.

### Validators

The Validator interface defines a validation rule for a field:

```typescript
interface Validator {
	validation: string  // A JavaScript formula that returns a boolean (true = valid)
	message: string     // The error message to display (can be a translation key)
}
```

Validators are evaluated using the same sandbox as computed properties. The `self` object gives access to all field values in the form.

A field with a failing validator is exposed as `aria-invalid`, its editor described by the error messages.

Example:
```yaml
validators:
  - validation: |
      return validate.notBlank(self, 'my-field-label')
    message: This field is required
  - validation: |
      const value = parseContent(self['my-number-field']?.[0]?.content) ?? 0
      return value >= 0 && value <= 100
    message: Value must be between 0 and 100
```

### SortOptions

Sort options control the ordering of choices in dropdown, radio-button, and checkbox fields:

```typescript
interface SortOptions {
	sort: 'asc' | 'desc' | 'natural'
	promotions?: string  // Comma-separated list of code ids to promote to the top
}
```

Example:
```yaml
sortOptions:
  sort: natural
  promotions: "none, *, empty, other"
```

### Computed Properties

Computed properties allow you to dynamically calculate the value of a field property or the value of the field itself based on other values in the form. The `computedProperties` field is a map where the key is the name of the property to compute and the value is a JavaScript formula (as a string) that returns the value for that property.

#### Field Properties

You can compute standard properties of a field (e.g., `readonly`, `hidden`, `label`, `span`, `styleOptions`, `alwaysVisible`). The formula is evaluated, and the result is directly assigned to the property.

Example:
```yaml
computedProperties:
  readonly: "return age > 18"
  hidden: "return !self['show-details']?.some((item) => item?.codes.some(code => code.id === 'yes'))"
  label: "return age > 18 ? 'Adult comment' : 'Child comment'"
```

The `hidden` computed property is particularly useful: when it evaluates to `true`, the field (or group, or subform) is not rendered at all.

#### Field Value (`value` and `defaultValue`)

Two special keys control the content of the field:

- **`defaultValue`**: Calculates the initial value of the field. This formula is evaluated when the form is initialized, and only if the field is empty.
- **`value`**: continuously calculates the value of the field. This overrides any manual input.

#### Return Value Format

When computing the value of a field (via `defaultValue` or `value`), the return value of the formula is automatically converted to the internal `FieldValue` format (`{ content: ..., codes: ... }`). The conversion rules are:

- **`FieldValue` object**: Used as is.
- **`number`**: Converted to `{ content: { '*': { type: 'number', value: ... } } }`.
- **`string`**: Converted to `{ content: { '*': { type: 'string', value: ... } } }`.
- **`boolean`**: Converted to `{ content: { '*': { type: 'boolean', value: ... } } }`.
- **`Date`**: Converted to a timestamp content (formatted as YYYYMMDDHHmmss).
- **`{ value: number, unit: string }`**: Converted to `{ content: { '*': { type: 'measure', value: ..., unit: ... } } }`.
- **Array**: Converted to a compound content.

#### Available functions

Formulas can use the [built-in functions](#built-in-functions) defined in the Form Values Container, such as `hasOption`, `score`, `text`, `parseContent`, etc.

### Codification

The Codification class represents a codification for a form or field. It is used to associate a code with a specific value, allowing for standardized data entry and analysis.
Commonly used codifications include ICD-10, ICPC-2, SNOMED-CT, and LOINC.
Codification systems can be specified at the form level but external codification providers can also be used.

### Translations

Translations can be provided at the form level or be provided by external translation providers.

## General architecture

```mermaid
flowchart
    DM[Form Data Model] --provides form structure--> RD[Renderer]
    FVC[Form values container] <--> RD
    RD --renders--> RDF[Rendered Form]
```

The form is defined by a Form object that contains all the necessary information to represent the form.
The renderer is responsible for rendering the form based on the form object. Several renderers can be implemented to render the form in different ways (e.g. as a web form, as a one section by page form (à la typeforms)).
The form values container is responsible for storing the values of the form. The form values container is immutable and can only be modified by creating a new form values container with the desired modifications.

### The form values container

All form value containers must implement a FormValuesContainer interface that declares the following methods:

- `compute(formula: string, sandbox?: S): Promise<T | undefined>` : computes a formula based on the values of the form, inside a provided sandbox. If no sandbox is provided, the default sandbox is used. Returns a promise.
- `getLabel(): string` : returns the label of the form values container (used to display the title of the form in hierarchical contexts)
- `getFormId(): string | undefined` : returns the id of the form values container
- `getDefaultValueProvider(label: string): (() => Promise<FieldValue | undefined>) | undefined` : returns a function that provides the default value for a specific field label.
- `getValues(revisionsFilter: (id: string, history: Version<Metadata>[]) => (string | null)[]): VersionedData<Value>` : obtains the values to be displayed in the form, using a filter to select the desired versioned data that are to be displayed in a specific field.
- `getMetadata(id: string, revisions: (string | null)[]): VersionedData<Metadata>` : obtains the metadata of a specific value, for the specified revisions.
- `getValidationErrors(): Promise<[FieldMetadata, string][]>`: returns a promise of the validation errors of the form values container for the values that are currently stored in it.
- `getChildren(): Promise<FormValuesContainer<Value, Metadata>[]>` : returns a promise of the children of the form values container.
- `setValue(label: string, language: string, data?: Value, id?: string, metadata?: Metadata): void` : modifies the value associated to a field in the form values container. The change is propagated through change listeners.
- `setMetadata(metadata: Metadata, id?: string): void` : modifies the metadata associated to a value in the form values container.
- `delete(valueId: string): void` : deletes a value from the form values container.
- `addChild(anchorId: string, templateId: string, label: string): Promise<void>`: adds a child to the form values container.
- `removeChild(container: FormValuesContainer<Value, Metadata>): Promise<void>` : removes a child from the form values container.
- `registerChangeListener(listener: (newValue: FormValuesContainer<Value, Metadata>) => void): void` : registers a listener that will be called whenever the form values container is modified.
- `unregisterChangeListener(listener: (newValue: FormValuesContainer<Value, Metadata>) => void): void` : unregisters a listener that was previously registered.
- `synchronise(): FormValuesContainer<Value, Metadata>`: makes sure the hierarchy of form value containers listeners is correctly connected internally. This method has to be called when a form value container that has been extract from a undo redo stack is reused.

It is very important to understand that the renderer has no knowledge of the inner-workings of the form values container.
It only knows how to render the form based on the form object and the values that are stored in the form values container.
The form values container is responsible for storing the values of the form and for providing the values to the renderer in a way that the renderer can understand, namely by providing values of the FieldValue type and metadata of the FieldMetadata type.

We cannot state enough how important it is to keep the form values container immutable. While this can seem cumbersome at first, it is a very powerful pattern that allows for easy undo/redo functionalities, easy state management, and easy debugging.
It also allows for optimisations as the values of the form values container can be reused in a new form values container if they have not changed.

It is also very important in the design to keep all code that is not under src/icure and src/conversion completely agnostic in terms of data model.
For example, it is not a good idea to make assumptions about the kind of data structure that are going to be available to the fields (like relying on it being a DecryptedService).

#### Formula engine

The formula engine is chosen when the container is built, through the third argument of `BridgedFormValuesContainer`:

```typescript
import { BridgedFormValuesContainer } from '@icure/form/lib/icure'

new BridgedFormValuesContainer(responsible, contactFormValuesContainer, 'quickjs' /* or 'insecure', or a function */, contact, …)
```

- **`'quickjs'`**: formulas run in QuickJS compiled to WebAssembly, isolated from the page: they only see what the sandbox and `interpreterContext` give them, values are copied in and out, and a runaway formula is interrupted (2 s of continuous synchronous work, 30 s for an async one, 64 MB of memory). Every container naming `'quickjs'` shares one runtime per page. The engine is loaded the first time a formula runs: a small JS glue chunk, then `emscripten-module.wasm` (about 500 KB, 230 KB compressed), which the glue locates with `new URL('emscripten-module.wasm', import.meta.url)`. Webpack 5, rspack and Vite emit that file as an asset without configuration; with other bundlers (esbuild, for one), copy it next to the glue. A Content-Security-Policy must allow `'wasm-unsafe-eval'` in `script-src`.
- **`'insecure'`**: the engine used before QuickJS — `new Function` with a `with (sandbox)` block, in the page's own realm. Nothing extra to load, and no WebAssembly. **It is not a security boundary**: a formula can reach the page through a function's constructor (`[].constructor.constructor('return window')()`), modify the prototypes of the page's built-ins, and freeze the page with an endless loop. Only use it for forms whose formulas you trust as much as your own code; it needs `'unsafe-eval'` in a Content-Security-Policy.
- **A function** `(formula, sandbox) => Promise<value>`: your own engine. `makeInterpreter()` and `makeInsecureInterpreter()` (from `@icure/form/lib/utils/interpreter`) build private instances, released with `dispose()`.

Without an interpreter, formulas are not evaluated.

#### Built-in functions

When using the `compute` method, the following functions and objects are available in the sandbox:

- **hasOption(item, option)**: Returns `true` if the item contains a code where the id equals `option` or the part after `|` equals `option`.
- **score(item)**: Calculates the total score by summing up the integer values found in the codes of the item (specifically the part of the code id after `|`).
- **text(item)**: formatting function that converts a field value (or an array of values) into a comma-separated string.
- **parseContent(content, toString)**: Helper function to extract and parse the content of a value, optionally converting it to a string.
- **validate.notBlank(self, label)**: a validation helper ensuring a specific field is not empty.
- **log**: direct access to console.log.
- **self**: a proxy object that gives access to all form field values by their field label. For example, `self['my-field']` returns an array of versioned values for that field.

The following standard JavaScript builtins are also available: `parseInt`, `parseFloat`, `Date`, `Math`, `Number`, `String`, `Boolean`, `Array`, `Object`, `Promise`.

Note: field values are also accessible directly by their label as variables in the formula scope. For example, if a field has `field: weight`, you can reference it as `weight` in a formula (equivalent to `self['weight']`).


### iCure Service mapping

The `BridgedFormValuesContainer` (in `src/icure/`) is the bridge between the generic `FormValuesContainer<FieldValue, FieldMetadata>` interface and the iCure Cardinal SDK's `DecryptedContact` / `DecryptedService` model. Each iCure `DecryptedService` is exposed to the renderer as a `(FieldValue, FieldMetadata)` pair, and writes are translated back to mutations on the underlying `DecryptedContact`. All conversions live in `src/icure/icure-utils.ts` and `src/icure/form-values-container.ts`.

#### Service → FieldValue / FieldMetadata

| `DecryptedService` field | Mapped to                          | Notes                                                                       |
|--------------------------|------------------------------------|-----------------------------------------------------------------------------|
| `id`                     | key of `VersionedData`             | The service id is the key under which versions are indexed.                 |
| `modified`               | `Version.modified`                 | Per-revision timestamp used to sort versions (most recent first).           |
| (parent contact `rev`)   | `Version.revision`                 | Revisions come from the wrapping `DecryptedContact.rev`.                    |
| `label`                  | `FieldMetadata.label`              | Falls back to `service.id` when missing.                                    |
| `responsible`            | `FieldMetadata.owner`              | Renamed on the way in and out.                                              |
| `valueDate`              | `FieldMetadata.valueDate`          | Passed through verbatim.                                                    |
| `tags` (`CodeStub[]`)    | `FieldMetadata.tags` (`Code[]`)    | Converted via `codeStubToCode`.                                             |
| `codes` (`CodeStub[]`)   | `FieldValue.codes` (`Code[]`)      | Converted via `codeStubToCode`.                                             |
| `content[language]`      | `FieldValue.content[language]`     | Converted via `contentToPrimitiveType` (see below).                         |

`FieldMetadata.discordantMetadata` is computed on the fly: it returns the subset of metadata whose values differ from the responsible/contact-of-the-day, so the renderer can flag revisions that look exceptional (different owner, date older than 24h, etc.).

#### DecryptedContent ↔ PrimitiveType

`DecryptedService.content` is a `{ [language]: DecryptedContent }` map. A `DecryptedContent` carries several mutually-exclusive value slots; `contentToPrimitiveType` picks the first non-empty slot in the order shown below, and `primitiveTypeToContent` writes the matching slot on the way back.

| `DecryptedContent` slot                  | `PrimitiveType`                                                  |
|------------------------------------------|------------------------------------------------------------------|
| `numberValue`                            | `{ type: 'number', value }`                                      |
| `measureValue` (`{ value, unit }`)       | `{ type: 'measure', value, unit }`                               |
| `stringValue`                            | `{ type: 'string', value }`                                      |
| `fuzzyDateValue`                         | `{ type: 'datetime', value }`                                    |
| `booleanValue`                           | `{ type: 'boolean', value }`                                     |
| `instantValue`                           | `{ type: 'timestamp', value }`                                   |
| `compoundValue` (`DecryptedService[]`)   | `{ type: 'compound', value: { [label]: PrimitiveType } }`        |

#### Visual overview

```mermaid
flowchart LR
    subgraph iCure["iCure Cardinal SDK"]
        Contact["DecryptedContact"]
        Service["DecryptedService"]
        Content["DecryptedContent"]
        Contact -- "services[]" --> Service
        Service -- "content[lang]" --> Content
    end

    subgraph Generic["Generic form model"]
        FM["FieldMetadata"]
        FV["FieldValue"]
        PT["PrimitiveType"]
        FV -- "content[lang]" --> PT
    end

    Service -- "id" --> Key[("VersionedData key")]
    Service -- "modified + contact.rev" --> Ver[("Version{revision, modified}")]

    Service -- "label" --> FM
    Service -- "responsible → owner" --> FM
    Service -- "valueDate" --> FM
    Service -- "tags (CodeStub→Code)" --> FM

    Service -- "codes (CodeStub→Code)" --> FV
    Content -- "contentToPrimitiveType" --> PT

    Content -- "numberValue" --> PTn["type: number"]
    Content -- "measureValue" --> PTm["type: measure"]
    Content -- "stringValue" --> PTs["type: string"]
    Content -- "fuzzyDateValue" --> PTd["type: datetime"]
    Content -- "booleanValue" --> PTb["type: boolean"]
    Content -- "instantValue" --> PTt["type: timestamp"]
    Content -- "compoundValue" --> PTc["type: compound"]

    PTn --> PT
    PTm --> PT
    PTs --> PT
    PTd --> PT
    PTb --> PT
    PTt --> PT
    PTc --> PT
```

The bridge is bidirectional: reads (`getValues`, `getMetadata`) follow the arrows above; writes (`setValue`, `setMetadata`) invert them, building a fresh `DecryptedService` whose `content[language]` is produced by `primitiveTypeToContent` and whose `codes`/`tags` are mapped back to `CodeStub`s.

### The renderer

The renderer is instantiated by the icure-form component and is responsible for rendering the form based on the form object and the form values container.

The icure-form component accepts the following properties:

- form: Form - the form object that represents the form to be rendered
- renderer: string - the name of the renderer to be used. Supported values:
  - `"form"` — standard 24-column grid layout
  - `"form:tab"` — renders each section as a tab
  - `"condensed"` — read-only review of a filled form as condensed text: the `form` grid and fields, always read-only (whatever `readonly` says), with no field frame or input background, multi-line fields as tall as their text (`rowSpan` no longer reserves rows, except on schema fields) and tightened spacing. `"condensed:tab"` renders each section as a tab. See [Read-only review: the condensed renderer](#read-only-review-the-condensed-renderer).
  - `"card"` — Typeform-style card sequence; defaults to one question per card. Equivalent to `"card:sparse"` (the only variant currently implemented). A `"card:dense"` variant that packs multiple questions per card will follow.
- visible: boolean - a boolean indicating if the form should be visible or not. Defaults to true.
- readonly: boolean - a boolean indicating if the form should be read-only or not. Defaults to false.
- displayMetadata: boolean - a boolean indicating if metadata (owner, date, etc.) should be displayed on fields. Defaults to false.
- hideEmptyFields: boolean - a boolean indicating if fields, groups, subform instances and (in the `form` renderer) sections that hold no answer should be omitted. Defaults to false. Effective only while `readonly` is true; otherwise ignored. Ignored by the `card` renderer. See [Read-only review: hiding empty fields](#read-only-review-hiding-empty-fields).
- role: string - the active viewer role. Sections, groups, fields and subforms whose `roles` does not include this value are hidden by both renderers. When unset (or `null`), no role filter is applied — items with `roles` are still rendered. See [Role-based visibility](#role-based-visibility).
- labelPosition: string - the favoured position of the labels in the form. Valid values: `'top'`, `'left'`, `'right'`, `'bottom'`, `'float'`. This option can or cannot be honoured by the renderer.
- formValuesContainer: FormValuesContainer<FieldValue, FieldMetadata> - the form values container that contains the values of the form
- language: string - the language in which the form should be displayed
- languageFallback: `false` | `true` | `'*'` | string - which text a field shows when its value has no content in `language` (e.g. a form filled in `fr`, reopened in `nl`). Content under the `'*'` wildcard matches every language and is always shown. Past it: `false` (default): nothing, the field looks empty. `true` or `'*'`: any other language. A language iso code (e.g. `'fr'`): that language only. Only text content is concerned: numbers, measures, dates, booleans and code selections read the same in any language and always fall back. Edits are written to `language` only; the other languages are kept.
- contentLanguage: string - the key of the fields' content that is displayed and saved, when it must differ from `language` (the language of labels and options). `'*'` is supported: content shared by every language. Defaults to `language`. A code chosen in a dropdown or in the suggestion palette is turned into text in `contentLanguage`, or in `language` when `contentLanguage` is `'*'`. Values computed by formulas are saved in the language of the `formValuesContainer`, so a host using `contentLanguage` should build its container with the same language.
- clearOtherLanguagesOnModify: boolean - when a value is saved, erase the content its service holds under every other key (other languages, and `'*'`), which the saved value makes obsolete. Re-saving an unchanged value erases them too; emptying the field removes the service. Defaults to false: the other languages are kept.
- languages: { [iso: string]: string } - a map of ISO language codes to display names for multi-language support
- optionsProvider: (language: string, codifications: string[], terms?: string[]) => Promise<Suggestion[]> - an optional provider that provides options for some fields of the form (like dropdown fields). May return a tree: see [Hierarchical suggestions](#hierarchical-suggestions).
- translationProvider: (language: string, text: string) => string - an optional provider that provides translations for the form
- ownersProvider: (terms: string[], ids?: string[], specialties?: string[]) => Promise<Suggestion[]> - an optional provider that provides owner suggestions. Always read as a flat list (`children` is ignored).
- suggestionProvider: (terms: string[], codifications: string[]) => Promise<Suggestion[]> - an optional provider feeding the suggestion palette of text, token and items-list fields that opt in — fields declaring `codifications`, or `suggestions: true`. Receives the field's `codifications`. May return a tree: see [Hierarchical suggestions](#hierarchical-suggestions).
- linksProvider: (sug: Suggestion) => Promise<{ href: string; title: string } | undefined> - an optional builder for the link carried by an inserted suggestion (and for fields with `links: true`). Applies to the same fields as `suggestionProvider`, plus fields declaring `links: true`.
- codeColorProvider: (type: string, code: string) => string - an optional colour category for the codes shown in text, token and items-list fields (e.g. the ICD chapter numeral). Applies to every such field; a `codeColorProvider` function on a field's `options` takes precedence.
- stencilProvider: (ids: string[], language: string) => Promise<Stencil[]> - an optional resolver of the stencil ids of schema fields to background images. A `stencilProvider` function on a field's `options` takes precedence. See [Schema fields](#schema-fields).
- revisionsFilter: (field: Field, id: string, history: Version<FieldMetadata>[]) => string[] - an optional callback to customize which revisions of a field value are visible. By default, revisions are filtered by matching field tags or label (see `getRevisionsFilter` in `src/utils/fields-values-provider.ts`). When provided, this callback replaces the default logic, receiving the field definition, the value id, and its full version history, and must return the list of revision strings to display.
- actionListener: (event: string, payload: unknown, domEvent?: Event) => void - an optional listener for action/button events. The third argument is the originating DOM event (e.g. the `MouseEvent` of the click that triggered it), forwarded so the handler can read modifier keys, cursor position, or call `preventDefault()`. See [Action events and delegated edition](#action-events-and-delegated-edition).

### Hierarchical suggestions

Two surfaces propose codes to the user: the **dropdown popover** (fed by `optionsProvider`) and the **suggestion palette** that opens under a text or token field while typing (fed by the field's `suggestionProvider`). Both accept a **tree** instead of a flat list. A `Suggestion` carries two optional properties for this:

```ts
type Suggestion = {
	id: string // `type|code|version`
	code?: string
	terms: string[] // the query terms this suggestion answers (the palette replaces their typed occurrence). The search on the terms is case-sensitive, it is important they will be found otherwise no suggestion will be inserted
	label: { [lng: string]: string } // what the user reads; the key `'*'` matches any language
	insertion?: { [lng: string]: string } // what replaces the matched terms, or what the dropdown stores; falls back to `label`
	children?: Suggestion[] // the node's children, to any depth, returned together with the node
	matched?: boolean // whether this node itself matched the search; absent means matched
	text?: string // deprecated: the monolingual predecessor of `insertion`, still accepted
}
```

#### Label, insertion, and the `'*'` language

A suggestion carries two localized maps, for two different jobs.

- **`label`** is what the user reads: the palette row, the dropdown option.
- **`insertion`** is what the choice produces: the text that replaces the typed terms in a text field, or the value a dropdown stores. When a provider omits it, it falls back to `label`, so a provider that wants both to be the same fills `label` alone.

Both maps accept the key **`'*'`**, which matches any language. An exact language key always wins over it. Use it for content that is the same everywhere — a person's name, a bare code number — instead of repeating it under every language:

```ts
{ id: 'ICD|J45.0|10', code: 'J45.0', terms: ['allergic'], label: { en: 'Predominantly allergic asthma', fr: 'Asthme allergique' }, insertion: { '*': 'J45.0' } }
{ id: 'owner-7', terms: [], label: { '*': 'Dr Smith' } } // an owner; no translation to give
```

A label with no entry for the current language falls back to `'*'`, then to the deprecated `text`, then to any other language it does hold, then to the id — a row in the wrong language beats a blank one. An **insertion** is stricter: it resolves `insertion` for the language, then `'*'`, then the deprecated `text`, then `label` **for that same language**, and stops there. It never falls back to another language, because the result is written into the record; when nothing resolves, nothing is inserted.

`text` still works. A provider that only fills it keeps behaving as before: it is read as a fallback for both roles. New code should fill `label` and, when the two differ, `insertion`.

The provider owns matching. It sets `matched` on every node it returns and the library never compares labels to the search terms, so accent folding, prefix search, synonyms and code-number lookup all stay on the host side. Return a root only when something in its subtree matched, and return the **full** child list of every node you return: the non-matching children are what the "… N more" row hides. A node returned with `matched: false` is context for a matching descendant. Providers that keep returning flat lists are unaffected.

Both surfaces apply the same rules:

- A node with a matching descendant opens automatically and shows only the children whose subtree matched, followed by a **"… N more"** row. Activating that row reveals the hidden children (collapsed) until the search changes.
- A node that matched by its own title and has no matching descendant stays **collapsed**; expanding it shows all its children.
- The chevron in front of a node toggles it; manual toggles and reveals are forgotten when the search changes.
- Opening a dropdown with an empty search box lists the roots collapsed; markers are ignored.
- A dropdown field's `sortOptions` apply within each sibling group, at every level.
- Selecting a node — root, intermediate or leaf — does exactly what a flat selection does. The dropdown stores that node's code alone (no ancestor path, no children) with its `insertion` as the field's value; the palette replaces the typed words with the node's `insertion`, linked through the field's `linksProvider`. A node without `terms` (typically an unmatched ancestor) replaces the same range as its first matched descendant.

Palette keys: **Tab** focuses the list (or inserts the focused row once the list is focused), **↑/↓** move across the visible rows, **→** expands a collapsed node, **←** collapses an expanded node or moves to the parent, **Enter** inserts (or reveals, on a "N more" row). Rows, chevrons and "N more" rows are also clickable. The palette is as wide as its field (at least 300px wide, and at least 300px tall), never taller than 80% of the viewport (it scrolls, keeping the focused row in view), and ellipses rows that do not fit on one line.

The palette providers are set once on `<icure-form>`, like `optionsProvider`, and reach the fields that opt in:

```html
<icure-form .form="${form}" .suggestionProvider="${(terms, codifications) => search(terms, codifications)}" .linksProvider="${(sug) => ({ href: `c-ICD://${sug.code}`, title: sug.label.en })}"></icure-form>
```

```yaml
- field: Diagnosis note
  type: text-field
  schema: styled-text-with-codes
  codifications: [ICD]      # opts in; the provider receives ['ICD']
- field: Free note
  type: text-field
  suggestions: true         # opts in without a codification; the provider receives []
  links: true               # opts in to the links provider only
```

A field opts in to `suggestionProvider` by declaring `codifications` or `suggestions: true`; it opts in to `linksProvider` by any of those or `links: true`. Fields that declare neither get no palette, as before. A `suggestionProvider` / `linksProvider` function set on a field's `options` (the original wiring) still takes precedence over the host-level ones. When no links provider applies, or it returns nothing, the selected suggestion is inserted as plain text.

Example result for the query `allergic`, two levels deep:

```json
[
	{
		"id": "ICD|J45|10",
		"code": "J45",
		"terms": [],
		"label": { "en": "J45 Asthma" },
		"matched": false,
		"children": [
			{ "id": "ICD|J45.0|10", "code": "J45.0", "terms": ["allergic"], "label": { "en": "Predominantly allergic asthma" }, "insertion": { "*": "J45.0" }, "matched": true },
			{ "id": "ICD|J45.1|10", "code": "J45.1", "terms": [], "label": { "en": "Nonallergic asthma" }, "matched": false },
			{ "id": "ICD|J45.9|10", "code": "J45.9", "terms": [], "label": { "en": "Asthma, unspecified" }, "matched": false }
		]
	}
]
```

This renders as *J45 Asthma* expanded over *Predominantly allergic asthma* and "… 2 more"; picking the allergic-asthma row writes `J45.0` — its `insertion` — not the label it displayed. Inline `codifications` declared in the form stay flat. Sample 12 of the demo app shows both surfaces on an ICD-10 chapter → code → thesaurus-term tree.

What an inserted suggestion leaves in the value: the field's `content` is stored as inline markdown for the `styled-text`, `text-with-codes` and `styled-text-with-codes` schemas (`[text](href "title")`, `**bold**`, `*italic*` — what the field's parser already reads), so links and styling survive a save and re-render; and the value's `codes` lists the codes named by the links, one per `c-<type>://<code>` entry of a link's `href` (`<code>` may also be a full `type|code|version` id; the version defaults to `1`). `text-document` behaves the same for codes; the plain `text` schema stays plain.

### Themes

Themes are applied by importing a theme module and calling its `registerTheme()` function before instantiating the `icure-form` component. The function registers all themed custom elements; importing the module no longer has side effects.

The available themes are:

- `default` - Minimal base theme
- `icure-blue` - Blue EHR-lite theme
- `kendo` - Kendo UI-inspired theme

```javascript
import { registerTheme } from '@icure/form/themes/icure-blue'

registerTheme()
```

#### Per-component style overrides

`registerTheme()` accepts an `overrides` map keyed by element tag name. Each value is a Lit `CSSResult` (or a raw CSS string, or an array of either) and is **appended after the theme CSS** on that component's `static styles`, so the cascade lets the override win without losing the theme baseline:

```javascript
import { css } from 'lit'
import { registerTheme } from '@icure/form/themes/icure-blue'

registerTheme({
  overrides: {
    'icure-button-group': css`.icure-button-group { outline: 2px solid magenta; }`,
    'icure-text-field': '.icure-text-field .input { border: 0; }',
  },
})
```

The supported keys are every tag the theme registers (e.g. `icure-form`, `icure-text-field`, `icure-button-group`, `icure-date-picker-field`, `icure-dropdown-field`, `icure-label`, `icure-button`, `icure-form-label`, `icure-form-button`, etc.). Call `registerTheme()` exactly once per page — calling it twice will throw because the custom elements are already defined.

### Role-based visibility

Sections, groups, fields and subforms can carry an optional `roles: string[]`. Combined with the `role` property on `<icure-form>`, this drives visibility in both renderers (`form` and `card`).

Semantics:

| Item state | `<icure-form role>` state | Behaviour |
|---|---|---|
| `roles` missing | any | visible |
| `roles: []` | any | hidden (explicit "no role can see this") |
| `roles: ['doctor', …]` | not set | visible (no filter active) |
| `roles: ['doctor', …]` | set, matches one of the values | visible |
| `roles: ['doctor', …]` | set, doesn't match | hidden |

Role applies recursively: hiding a section drops all its descendants, hiding a group drops its children, hiding a subform drops the embedded forms.

Example — a section, group and field reserved for clinicians:

```yaml
form: BMI
sections:
  - section: Patient input
    fields:
      - field: weight
        type: measure-field
      - field: height
        type: measure-field
  - section: Clinician notes
    roles: ['doctor']
    fields:
      - field: assessment
        type: text-field
        multiline: true
```

```html
<icure-form .form="${this.form}" role="patient" renderer="card"></icure-form>
<!-- The "Clinician notes" section is hidden. Switch to role="doctor"
     (or omit role) to make it visible again. -->
```

There is no built-in migration for the legacy `hiddenForPatient` flag; any `hiddenForPatient: true` in saved YAML/JSON is silently dropped on parse. Update existing form definitions to use `roles` directly.

### Accessibility

Each field's editor exposes a role and an accessible name taken from the field's label:

- text, measure, number, date-time, time, token and items-list fields are a `textbox` (`aria-readonly` when readonly);
- the date-only field is a `combobox` whose popup is the calendar `dialog`. Enter, Space or Alt+ArrowDown open it, Escape closes it, and picking a day closes it and gives the focus back;
- the dropdown's input is named by its label too.
- radio buttons form a `radiogroup` and checkboxes a `group`, named by the field's label. When that label isn't shown (a lone option repeating it, or a checkbox with no options), a checkbox with no text of its own is named after the field.

- a schema field's canvas is an `img` named by the field's label and described by a live summary of the drawing ("Face: 3 strokes, red and blue"). Its toolbar is a `toolbar`, a single tab stop walked with the arrow keys, Home and End; tools, colours, widths and stencils are radio groups inside it. Ctrl/Cmd+Z undoes and Ctrl/Cmd+Shift+Z (or Ctrl+Y) redoes.

`aria-required` comes from the field's `required` property (on a radio group, not on a checkbox group, where ARIA doesn't allow it), `aria-invalid` and `aria-describedby` from its validators. Icon-only buttons (reset, metadata bar, dropdown and calendar triggers) carry an `aria-label`, translated through the form's translations when they define `Reset`, `Author`, `Value date`, `Version`, `Language`, `Show options` or `Choose date`.

Freehand drawing on a schema field cannot be done from the keyboard: it needs a pointer (mouse, finger or pen). Everything else can — choosing the tool, the colour and the width, undo, redo, clear and its confirmation, and switching stencil. ARIA does not allow `aria-required` on an image, so a required schema field says "required" in its summary instead.

A label's id is built from the field's position in the form definition (`Field.index`). Instances of one subform therefore share ids, which is safe: each field renders its label and its editor in its own shadow root, and `aria-*` references never cross it.

### Read-only review: hiding empty fields

Set `hideEmptyFields` on `<icure-form>` alongside `readonly` to get a compact read-only view that shows only fields that were actually answered. It is honoured by the `form` and `form:tab` renderers, re-evaluated on every render pass exactly like computed `hidden` (so swapping the `formValuesContainer` updates the visible set), and ignored while `readonly` is `false` or by the `card` renderer. `roles` and computed `hidden` are applied first and are unaffected: an element they hide is never a candidate for survival, `alwaysVisible` or not.

A Field is **empty** when it has no stored value, or when every stored value's most recent version has no codes and no non-blank primitive in any language. Language is not considered: an answer written in one language keeps the field visible for a viewer in another.

| Type | Non-blank when |
|---|---|
| `string` | trimmed length > 0 |
| `number` | a defined, non-NaN number |
| `boolean` | defined (`false` counts as an answer) |
| `timestamp`, `datetime` | defined |
| `measure` | a defined, non-NaN `value` (a unit alone does not count) |
| `compound` | at least one member is non-blank, applying these rules recursively |

Preserved-but-invalid date/time text is a non-blank string, so such a field stays visible together with its warning. `label` and `action` fields carry no value and are outside this predicate; they survive only through their container.

With `hideEmptyFields` active, an element survives when it is a non-empty field, or is marked `alwaysVisible` (statically or via a truthy computed property), or is a container with at least one surviving child. The cascade:

- **Field** — rendered if it survives; otherwise omitted.
- **Group** — rendered with its title and surviving children if any child survives. If no child survives and the group is `alwaysVisible`, rendered as title only (bordered or borderless as authored — a borderless `alwaysVisible` empty group therefore renders nothing visible). Otherwise omitted, together with its labels and buttons.
- **Subform instance** — rendered if any field in the embedded form survives; otherwise omitted. The subform heading is rendered if at least one instance survives or the subform is `alwaysVisible`; otherwise omitted.
- **Section, plain `form`** — rendered if any child survives, or if the section is `alwaysVisible`. Otherwise omitted. A section has no visible title of its own in this layout, so an `alwaysVisible` empty section keeps its (now empty) grid but renders nothing visible.
- **Section, `form:tab`** — the tab bar is unaffected: every section keeps its tab, and `alwaysVisible` on a section is meaningful only in plain `form`. The active section renders its surviving content, or an empty page when nothing survives.
- **Whole form** — in plain `form`, when no section survives the element renders nothing; in `form:tab` the tab bar remains and the active page is empty. No event, attribute or placeholder is emitted either way.

`alwaysVisible` is the author's per-element exemption from `hideEmptyFields`. It is available on `Field`, `Group`, `Subform` and `Section`; on `Field`, `Group` and `Subform` it may also be supplied as `computedProperties.alwaysVisible`, evaluated per render like any other computed property, while on `Section` it is static only. It never overrides `roles` or computed `hidden` — an element those rules hide stays hidden regardless of `alwaysVisible`.

In `form:tab`, an inactive section is never evaluated: no value is read and no formula is computed for it, so every section always keeps its tab even when it turns out to hold nothing. This is a hard constraint of the tab layout, not an oversight — see [ADR 0001: Inactive tab sections are never evaluated](./code-docs/adr/0001-lazy-tab-evaluation.md).

Example — `alwaysVisible` on a field and on a group:

```yaml
form: Vitals
sections:
  - section: main
    fields:
      - field: allergies
        type: token-field
        alwaysVisible: true    # keep the box even when nothing was recorded
      - group: measures
        span: 24
        alwaysVisible: true    # keep the heading even if weight and height are both empty
        fields:
          - field: weight
            type: measure-field
          - field: height
            type: measure-field
      - field: notes
        type: text-field
        multiline: true        # disappears entirely if left blank
```

```html
<icure-form
	.form="${this.form}"
	.readonly="${true}"
	.hideEmptyFields="${true}"
	.formValuesContainer="${this.formValuesContainer}"
></icure-form>
```

### Read-only review: the condensed renderer

`renderer="condensed"` shows a filled form as text, for reviewing a past encounter:

```html
<icure-form .form="${form}" .formValuesContainer="${fvc}" renderer="condensed" hideEmptyFields></icure-form>
```

It renders the same grid, sections, groups, subforms and fields as `form`, always read-only, so `hideEmptyFields` applies even without `readonly`. The look differs:

- no field draws a frame, an input background or a focus shadow, and the dropdown's arrow is hidden;
- a multi-line field is as tall as its text: the editor no longer reserves `rowSpan` lines and the field no longer spans `rowSpan` grid rows (a schema field keeps its `rowSpan`, which sizes its drawing);
- rows, labels, group titles and subform instances are closer together.

The fields' internals live in nested shadow roots, so the look travels as CSS custom properties set on the renderer's `.icure-form-condensed` wrapper. They inherit across shadow boundaries, and each rule that reads one falls back to the regular value. A host that redraws the fields with its own stylesheet (a theme `overrides` entry) reads the same properties to stay frameless in this renderer:

| Property | Condensed value | Reads it |
|---|---|---|
| `--icure-input-border-width` | `0px` | the frame of an input |
| `--icure-input-background` | `transparent` | the ground of an input |
| `--icure-input-padding` | `0px` | the inner padding of an input |
| `--icure-input-focus-shadow` | `none` | the shadow of a focused input |
| `--icure-input-min-height` | `0px` | the minimum height of an input |
| `--icure-editor-min-height` | `0px` | the minimum height of a text editor (otherwise its lines) |
| `--icure-label-min-height` | `0px` | the minimum height of a field label |
| `--icure-dropdown-arrow-display` | `none` | the dropdown's arrow |
| `--icure-form-row-gap`, `--icure-field-gap`, `--icure-field-padding-top`, `--icure-field-option-height`, `--icure-field-error-margin-top` | as in a `compact` section | the spacing of rows, options and errors |

The default theme reads them. The `kendo` and `icure-blue` themes draw their own input frames with fixed values and are not frameless in this renderer yet.

For instance, a host stylesheet that frames inputs itself:

```css
:host .icure-input {
	border: var(--icure-input-border-width, 1px) solid var(--line);
	background: var(--icure-input-background, var(--surface));
	min-height: var(--icure-input-min-height, 44px);
}
```

### Listeners and notifications

Listeners are being used to update the form values container when they are modified. As the form values container is immutable, it is necessary to create a new form values container when a modification is made.
This new form values container is then passed to the listeners that are registered to the original form values container. The listeners is the only part of the form values container that is mutable.
In a way, the listeners are not really part of the form values container, but are rather a kind of metadata. In a hierarchy of form values containers, the listeners that connect the form values containers together are maintained automatically.
However, when a form values container is extracted from a undo/redo stack, the hierarchy of listeners has to be restored. In this case, the synchronise method has to be called to make sure the hierarchy is correctly connected.

You'll find here a sequence diagram that shows how notifications are listened to and propagated in the form system:

```mermaid
sequenceDiagram
    actor P as Program
    participant PB as Parent Bridge
    participant PC as Parent Contact
    participant CB as Child Bridge
    participant CC as Child Contact
    rect rgba(0, 0, 255, .1)
    Note over P: Create Child
    P->>+PB: Add child
    PB->>+PC: Add child
    PC->>CC: Create child
    Note over PC,CC: PC listens to CC changes
    PC->>PB: Notify
    PB->>P: Notify
    P->>PB: Get children
    PB->>PC: Get children
    PC->>PB: Children [CC]
    PB->>PB: Wrap
    PB->>CB: Create
    Note over CB: CB is very short lived
    PB->>-P: children [CB]
    end
    rect rgba(0, 255, 255, .1)
    Note over P: Change in child CB
    P->>CB: Change in CB
    CB->>CC: Change in CC
    CC->>PC: Notifies with CC*
    PC->>PB: Notifies with PC* [CC*]
    PB->>P: Notifies with PB* <PC*[CC*]>
    P->>PB: Get children [PB*]
    PB->>PC: Get children [PC*]
    PC->>PB: Children [CC*]
    PB->>PB: Wrap
    PB->>CB: Create CB*
    Note over CB: CB* is very short lived
    PB->>P: children [CB*]

    end
```

### Token fields

A token field (`type: token-field`, or any `text-field` using a `tokens-list` schema) renders its value as a list of discrete tokens. Each token is stored as an independent value (one `FieldValue` per token), so adding, editing, or deleting a single token never disturbs the others.

The available token schemas are `tokens-list`, `styled-tokens-list`, `tokens-list-with-codes`, and `styled-tokens-list-with-codes`.

#### Deletable tokens

Set `tokenDeleteButton: true` to show a small delete cross on each token. Clicking the cross removes that token (and only that token):

```yaml
- field: allergies
  type: token-field
  multiline: true
  tokenDeleteButton: true
```

### Action events and delegated edition

Action buttons (`type: action`), token fields with delegated edition, and readonly fields can fire events to the host application instead of mutating the form directly. The host receives them through the `actionListener` callback passed to `<icure-form>`:

```typescript
const actionListener = (event: string, payload: unknown, domEvent?: Event) => { /* ... */ }
```

- **`event`** — the field's `event` string.
- **`payload`** — the field's static `payload` (for action buttons) or a contextual payload (for delegated token edition, see below).
- **`domEvent`** — the originating DOM event (typically the `MouseEvent` of the click). It is forwarded so the handler can inspect modifier keys / coordinates or call `preventDefault()`.

#### Delegated edition on token fields

By default, clicking a token field opens its inline editor. Setting `delegatedEdition: true` flips this: clicks no longer edit inline — they fire the `actionListener` with the field's `event` name, handing control to the host. This is useful when tokens must be added or edited through a custom dialog, a picker, or a backend lookup rather than free text.

The payload tells the host **what** was clicked:

- Clicking an **existing token** passes `{ valueId, content }`, where `valueId` is the value's id (the underlying service id in the iCure bridge) and `content` is the token's current text. Use it to edit that specific value in place.
- Clicking an **empty area** of the field passes `undefined` — treat it as "add a new token".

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
    // Edit the clicked token in place — target its existing value id.
    fvc.setValue('allergies', language, { content: { [language]: { type: 'string', value: pickReplacement(clicked.content) } }, codes: [] }, clicked.valueId)
  } else {
    // Empty-area click — append a new token (id omitted ⇒ new value).
    fvc.setValue('allergies', language, { content: { [language]: { type: 'string', value: pickNewAllergy() } }, codes: [] })
  }
}
```

> Note: write the token content under the same `language` the form is rendered in. Writing it under a different language stores text the editor never displays, producing a visually empty token.

#### Read-only fields and `readOnlyEvent`

A **readonly** field is inert by default. Setting `readOnlyEvent` opts it in: clicking the readonly field then fires the `actionListener` with the `readOnlyEvent` name. This lets the host open a viewer (a details dialog, an audit panel, …) for values that cannot be edited in place. As with delegated edition, the mousedown of an opted-in field is swallowed so it never gains focus or a text selection; readonly fields without `readOnlyEvent` keep the normal browser behavior (their text can still be selected and copied).

The payload follows the same convention as delegated edition: clicking an **existing token** passes `{ valueId, content }`, clicking anywhere else passes `undefined`.

A `delegatedEdition` token field that is also readonly fires `readOnlyEvent` instead of `event` — the edition delegation is suspended while the field is readonly, so the host can distinguish "edit this value" from "just show it". If such a field has no `readOnlyEvent`, it is simply inert while readonly.

```yaml
- field: allergies
  type: token-field
  multiline: true
  delegatedEdition: true
  event: edit-allergies       # fired while the field is editable
  readOnlyEvent: view-allergies # fired while the field is readonly
  computedProperties:
    readonly: return !!validated[0]?.content
```

```typescript
const actionListener = (event: string, payload: unknown) => {
  const clicked = payload as { valueId?: string; content?: string } | undefined
  if (event === 'edit-allergies') openAllergyEditor(clicked)
  else if (event === 'view-allergies') openAllergyViewer(clicked)
}
```

### Custom field editors (the edit-request hook)

Each ProseMirror text schema is described by a `SchemaSpec` (`src/components/icure-text-field/schema/schema-spec.ts`) that bundles its ProseMirror schema, whether it is multivalue, how primitives are extracted, and an optional `onEditRequest` hook. The hook lets a host intercept an edit attempt and provide its own editing experience:

```typescript
interface EditRequestContext {
  trigger: 'token-click' | 'field-edit'   // a token was clicked, or the field gained edit focus
  tokenId?: string                          // id of the clicked token (token-click only)
  tokenContent?: string                     // text of the clicked token
  label: string
  language: string
  schema: IcureTextFieldSchema
  readonly: boolean
  actionListener?: (event: string, payload: unknown, domEvent?: Event) => void
  domEvent?: Event
}

interface SchemaSpec {
  proseMirror: ProseMirrorSchemaSpec
  multivalue: boolean
  primitiveTypesExtractor?: (doc, ctx) => [string, PrimitiveType][]
  onEditRequest?: (ctx: EditRequestContext) => Promise<boolean>  // resolve true if the host handled it
}
```

Returning `true` from `onEditRequest` tells the field the host has taken over the edition (the inline editor is suppressed); returning `false` lets the default inline editing proceed. The `delegatedEdition` flag described above is the built-in, declarative path for the common token-field case; `onEditRequest` is the lower-level programmatic hook for fully custom editors.

### Schema fields

A `schema-field` is a clinical schema: a freehand drawing over a background image, the **stencil**, such as a body outline, a face, a cervix or a breast. It is meant for tablets during consultations (dermatology, gynaecology, plastic surgery), and works with a mouse too. It is a value-bearing field like any other: its value is stored through the form values container, versioned like other values, and shown read-only in past forms.

```yaml
- field: Schéma                 # label and identifier, like every field
  type: schema-field
  shortLabel: Schéma visage
  span: 24
  stencils: [face]              # ids the host resolves, or inline { id, label, src, width, height }
  defaultStencil: face          # optional; else the first of `stencils`; none → a blank canvas
  colors: ['#1a1a1a', '#d32f2f', '#1976d2', '#388e3c']   # optional palette, first = default
  strokeWidths: [2, 4, 8]       # optional, in stencil pixels
  tags: [SK-NATURE|observation|1]
  required: false
```

**Stencils.** icure-form ships no images: they belong to the host, which resolves stencil ids through a `stencilProvider` set on `<icure-form>` (or per field, in `options.stencilProvider`):

```ts
form.stencilProvider = async (ids: string[], language: string): Promise<Stencil[]> => myLibrary.filter((s) => ids.includes(s.id))
// interface Stencil { id: string; label?: string; src: string; width: number; height: number; mime?: string }
```

`width` and `height` are the image's natural size, and they become the coordinate space of drawings made on it. `src` is an `http(s)` URL, a relative URL or a `data:image/…` URI; any other scheme is ignored. When a stencil cannot be resolved — no provider, an unknown id, a load error — the field still works on a blank canvas of the stored size (800 × 600 for a new drawing) and says "Background image unavailable". It never throws.

The ids a consumer already uses are `body-female`, `body-male`, `face`, `abdomen`, `cervix`, `uterus-hysteroscopy`, `perineum`, `breasts` and `breast-front`.

**Drawing.**
- Strokes are drawn with Pointer Events.
- A pen records pressure, and a palm resting on the screen while a pen draws is ignored.
- A single finger draws; two fingers never do. The canvas takes every touch (`touch-action: none`), so the page scrolls and zooms from outside it.
- The toolbar offers a pen, a translucent highlighter, an eraser (it removes the stroke under the pointer), the colours, the widths, undo and redo, clear (confirmed inline), and a stencil selector when the field has more than one stencil. Switching stencil on a drawing asks first, because the coordinate space changes and the drawing starts over.
- Each stroke, erase, undo, redo or clear is one `setValue` on the container, never one per pointer move.
- A field that is read-only — the form, the field, a computed `readonly`, or a past revision chosen in the metadata bar — shows the drawing with no toolbar. Under `hideEmptyFields`, a drawing without strokes is empty.

**The stored value** is the primitive `{ type: 'schema', value: SchemaDrawing }`: a compact, versioned vector drawing, never an image.

```ts
interface SchemaDrawing {
  format: 'icure-schema'
  v: 1
  stencil: string | null        // the stencil id drawn on; null for a blank canvas
  width: number; height: number // the coordinate space: the stencil's natural size
  strokes: Stroke[]
}
interface Stroke {
  tool: 'pen' | 'highlighter'   // the eraser removes strokes; it is not stored
  color: string                 // #rrggbb
  width: number                 // in drawing units
  points: string                // base64 of a little-endian Int16 array: x,y[,pressure] per point, delta-encoded
  pressure?: true               // set when every point carries a pressure (0–1023)
}
```

Coordinates are integers in stencil pixels, so a drawing looks the same at any display size. The first point of a stroke is absolute; every next one is a delta from the previous. The editor drops points closer than 1.5 units to the previous one and simplifies each stroke within 0.75 units, so no line moves by more than its integer rounding already does. A typical drawing of about 50 strokes stays under 20 KB.

Formulas see a drawing as `{ stencil, strokes }`: its stencil id and its number of strokes, nothing else.

In the iCure bridge, the drawing is the UTF-8 JSON in `DecryptedContent.binaryValue` (an `Int8Array`), encrypted by Cardinal like any other content. A version is a service revision, as for any field; the service has no `documentId` and no attachment. Only a `binaryValue` holding an `icure-schema` JSON reads back as a drawing: any other binary still reads as no value.

**Helpers.** The model entry point exports pure, DOM-free helpers, usable in Node and in workers to print, build PDFs or thumbnails:

- `encodeStroke(points, withPressure?)` and `decodeStroke(stroke)` convert between `{ x, y, p? }` points and a stroke's `points`;
- `parseSchemaDrawing(input)` reads a drawing from an object or its JSON text, and returns `null` — never throws — on anything it cannot read (garbage, another `format`, a future `v`, a malformed stroke);
- `schemaDrawingToSvg(drawing, stencil?)` returns a standalone SVG document. Colours are validated, every other value is escaped, and an unsafe stencil `src` is left out;
- `simplifyStroke(points, tolerance?)` is the simplification the editor applies.

Import them from `@icure/form/components/model`, not from the package root: the root reads `localStorage` when it loads, which Node and workers don't have.

The library makes no network call of its own (only the stencil `<img>` loads its `src`). It never sets `innerHTML` with a value, and it never logs values.

### JSON/YAML representation

The form can be represented in JSON or YAML format. Here is an example of a form in JSON format:

```json
{
	"form": "Example form",
	"sections": [
		{
			"section": "Section 1",
			"fields": [
				{
					"field": "Field 1",
					"type": "text-field",
					"tags": ["tag1", "tag2"],
					"options": {
						"placeholder": "Enter text here"
					}
				},
				{
					"field": "Option 1",
					"type": "checkbox"
				}
			]
		}
	]
}
```

And here is the same form in YAML format:

```yaml
form: Example form
sections:
  - section: Section 1
    fields:
      - field: Field 1
        type: text-field
        options:
          placeholder: Enter text here
        tags:
          - tag1
          - tag2
      - field: Option 1
        type: checkbox
```

A form can have `codifications`, `translations` and `subForms` defined, to be references in sub-forms.

```yaml
form: Example form
codifications:
  - type: MS-ABORTION-COMPANION-TYPE
    codes:
      - id: partner
        label:
          nl: Partner
          fr: Partenaire
      - id: friend
        label:
          nl: Vriend(in)
          fr: Ami(e)
translations:
  - language: fr
    translations:
      Confirm: Valider
      Present: Présent
      BMI: IMC
  - language: nl
    translations:
      Confirm: Bevestig
      Present: Aanwezig
      BMI: BMI
subForms:
  c789794e-d0f4-8988-1234-e758a782473b:
    form: BMI
    description: BMI
    sections:
      - section: Section 1
        fields:
        - field: BMI
          type: measure-field
```

Inside a form, a field can have a `computedProperties` property that allows to compute the value of the field based on other fields.
A default value can also be provided.

```yaml
form: BMI
sections:
  - section: main
    fields:
      - field: weight
        type: measure-field
        computedProperties:
          defaultValue: |
            return { content: { '*': { type: 'measure', unit: 'kg' } }, codes: [] }
      - field: height
        type: measure-field
        computedProperties:
          defaultValue: |
            return { content: { '*': { type: 'measure', unit: 'cm' } }, codes: [] }
      - field: bmi
        type: measure-field
        readonly: true
        computedProperties:
          value: |
            const w = parseContent(weight[0]?.content)
            let h = parseContent(height[0]?.content)
            if (!w || !h) { return undefined }
            if (h > 3) { h = h / 100 }
            return { content: { '*': { type: 'measure', value: w / (h * h) } }, codes: [] }
```

Fields can be grouped. Everywhere where a field can be used, a group can be used as well.

```yaml
form: Groups
sections:
  - section: main
    fields:
      - group: measures
        borderless: true
        span: 24
        fields:
        - field: weight
          type: measure-field
        - field: height
          type: measure-field
```

A group's `styleOptions.alignItems` sets the vertical alignment of its children in their grid row (CSS `align-items`: `start`, `center`, `end`, `stretch`). By default checkboxes and buttons sit at the bottom of their cell to line up with the input boxes beside them; `alignItems: start` aligns every child to the top instead.

```yaml
      - group: line
        borderless: true
        styleOptions:
          alignItems: start
        fields: […]
```

Sub-forms allow you to include one of several forms in another form. The sub-form content can either be referenced explicitly or obtained through reference from the previously declared subForms. Subforms support a `labels` property with `add` and `remove` keys to customize the button texts.

```yaml
form: Example form
subForms:
  c789794e-d0f4-8988-1234-e758a782473b:
    form: BMI
    description: BMI
    sections:
      - section: Section 1
        fields:
          - field: BMI
            type: measure-field
sections:
  - section: main
    fields:
      - subform: choice
        id: 1cfebef7-81c7-4641-9a49-7b8aabba9660
        labels:
          add: Add a BMI measurement
          remove: Remove
        forms:
          abc9794e-d0f4-8988-1234-e758a782473b:
            form: BMI
            description: BMI
            sections:
              - section: Section 1
                fields:
                  - field: BMI
                    type: measure-field
        refs:
          - c789794e-d0f4-8988-1234-e758a782473b
```

## Development

| Task | Command |
|---|---|
| Run the demo app | `yarn start` |
| Build the library (`lib/`) | `yarn build` |
| Unit tests (Jest) | `yarn test` |
| Demo end-to-end tests (Playwright) | `yarn test:e2e:app` |
| Lint | `eslint . --ext .ts` |

The demo application lives under `app/` and showcases each feature as a numbered sample (`app/samples/NN-*.yaml`). Its Playwright suite under `app/e2e/` drives those samples through the real rendered components and is the closest thing to living documentation of runtime behaviour.

See [WHATSNEW.md](./WHATSNEW.md) for a per-version summary of new features and how to use them.
