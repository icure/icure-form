# FHIR Questionnaire — gap analysis against the icure-form model

Scope: FHIR R6 `Questionnaire`, plus the SDC implementation guide (Structured Data Capture), because almost all
rendering and behaviour in real-world Questionnaires lives in SDC extensions, not in the core resource.

R6 caveat: R6 is not final yet. The `Questionnaire` resource is carried over from R5 with mostly editorial changes
(R5 added `answerConstraint`, `disabledDisplay`, and renamed `choice`/`open-choice` to `coding`). Re-check this
analysis against the final R6 publication before implementation.

Legend: ✅ direct mapping · 🟡 expressible through a translation layer · ❌ cannot be rendered or represented today

## 1. Structure and identity

| Questionnaire | icure-form today | |
|---|---|---|
| `item.type = group` | Group (or Section at top level) | ✅ |
| `item.type = display` | Field `type: label` | ✅ |
| Nested items under a **question** (child questions hanging off an answer) | Fields are leaves; only Groups have children | ❌ |
| `item.linkId` (stable id, independent of the text) | The Field's `field` name is both its id and its translation key and its formula variable | 🟡 needs a separate id |
| `item.text` / `prefix` / `shortText` (SDC) | `field` / `shortLabel`; no prefix (e.g. "1.a") | 🟡 |
| `item.code` (concepts the question means, e.g. LOINC) | Field `tags` (string list) | 🟡 tags are not Codings |
| `item.definition` (link to an ElementDefinition) | — | ❌ (only meaningful for definition-based extraction) |
| `Questionnaire.url` / `version` / `status` / `derivedFrom` | Form `id`, no version or status | 🟡 metadata only |
| Modular forms (SDC `subQuestionnaire`, assemble) | Subform `refs` + `subForms` library | 🟡 Subform is a repeatable *instance* container, not an inline include |
| Repeating group (`repeats: true` on a group, `minOccurs`/`maxOccurs`) | Subform instances (add/remove) | 🟡 different shape: a Subform instance is a separate child form, not an inline group repeat; no min/max |
| Repeating question (several answers to one item) | `items-list-field`, `token-field`, multi-select checkbox | 🟡 per type only (no repeating date, number, measure) |

## 2. Answer types

| Questionnaire `item.type` | icure-form | |
|---|---|---|
| `boolean` | `checkbox` (single) | ✅ |
| `decimal` / `integer` | `number-field` | 🟡 no integer constraint |
| `date` / `dateTime` / `time` | `date-picker` / `date-time-picker` / `time-picker` | ✅ (partial dates such as year-only: ❌) |
| `string` / `text` | `text-field` (single / multiline) | ✅ |
| `url` | `text-field` | 🟡 no URL validation or link rendering |
| `coding` + `answerOption` | `dropdown-field` / `radio-button` / `checkbox` with inline codifications | ✅ |
| `coding` + `answerValueSet` (canonical URL, expanded by a terminology server) | host options provider, keyed by codification type, not by ValueSet URL | 🟡 needs a ValueSet → provider bridge |
| `answerConstraint = optionsOrString` (open choice) | `hasOther` | 🟡 |
| `answerConstraint = optionsOrType` (option or a typed value, e.g. a date) | — | ❌ |
| `answerOption` with `valueInteger` / `valueDate` / `valueTime` / `valueString` | Options are Codes | 🟡 must be wrapped as codes |
| `answerOption.initialSelected` | `computedProperties.defaultValue` | 🟡 |
| `quantity` (+ SDC `unitOption` / `unitValueSet`) | `measure-field` with one fixed unit | 🟡 single unit ✅, a unit picker ❌ |
| `attachment` (+ `mimeType`, `maxSize`) | — (no file upload) | ❌ |
| `reference` (+ `referenceResource`, `referenceProfile`, `candidateExpression`) | — (closest: host lookups via the owners provider) | ❌ |
| `question` (abstract, R5+) | — | n/a |

## 3. Behaviour and logic

| Questionnaire / SDC | icure-form today | |
|---|---|---|
| `enableWhen` + `enableBehavior` (all/any) | `computedProperties.hidden` (JavaScript) | 🟡 generate a JS expression |
| `disabledDisplay = hidden` | `hidden` | ✅ |
| `disabledDisplay = protected` (shown greyed out, answers kept out of the response) | `readonly` greys out but does not exclude the answer | 🟡 |
| `required` | `required` (aria only) + validators | 🟡 must generate a validator |
| `readOnly` | `readonly` | ✅ |
| `maxLength`, SDC `minLength`, `minValue`, `maxValue`, `maxDecimalPlaces`, `regex`, `minOccurs`/`maxOccurs` | validators (JavaScript) | 🟡 generate validators |
| SDC `targetConstraint` (FHIRPath invariant + human message) | validators | 🟡 if the expression language is solved |
| SDC expressions: `calculatedExpression`, `initialExpression`, `enableWhenExpression`, `answerExpression`, `variable`, `answerOptionsToggleExpression` — written in **FHIRPath** (or CQL) | `computedProperties.value` / `defaultValue` / `hidden` — written in **sandboxed JavaScript** | ❌ no FHIRPath or CQL engine |
| SDC `launchContext` (patient, encounter, user, location as named inputs) | host formula context (13-host-lookups) | 🟡 different contract |
| SDC `itemWeight` / `ordinalValue` + scoring via expressions | scores written as JS formulas (15-score2, 16-framingham) | 🟡 |
| `initial` (static initial values) | `computedProperties.defaultValue` | ✅ |
| Population from FHIR data (`initialExpression`, `itemPopulationContext`, observation-based population with `observationLinkPeriod`) | — | ❌ no FHIR data source |
| Extraction (definition-based, observation-based, template-based) into FHIR resources | Answers are stored as iCure Services in a Contact | ❌ different output model |
| Adaptive questionnaires (`$next-question`) | — | ❌ |
| `signatureRequired` | — | ❌ |

## 4. Rendering (SDC rendering extensions)

| Questionnaire / SDC | icure-form today | |
|---|---|---|
| `itemControl`: `drop-down`, `radio-button`, `check-box` | dropdown / radio / checkbox | ✅ |
| `itemControl`: `autocomplete`, `lookup` | Suggestion palette, Dropdown popover search | ✅ |
| `itemControl`: `slider` (+ `sliderStepValue`), `spinner` | — | ❌ |
| `itemControl`: `gtable` / `htable` / `table` / `grid` (matrix questions: rows × answer columns) | 24-column grid, no table or matrix layout | ❌ (can be approximated with Groups of radios) |
| `itemControl`: `page`, `tab-container` | Sections + `form:tab` renderer; card renderer | 🟡 only at the top level, not on any group |
| `itemControl`: `header` / `footer` | — | ❌ |
| `itemControl`: `inline`, `prompt`, `unit`, `lower`, `upper`, `flyover`, `help`, `legal` (display children qualifying a question) | `labels` positions (top/left/right/bottom/float) | 🟡 help popovers and flyovers ❌ |
| `choiceOrientation` (horizontal / vertical) | `styleOptions.direction` | ✅ |
| `rendering-xhtml` / `rendering-markdown` on `text` (rich question text) | Labels are plain strings (rich text exists only as an answer type) | ❌ |
| `rendering-style` (inline CSS), `width`, `columns` | `span` / `width` / `styleOptions`; themes | 🟡 |
| `displayCategory` (instructions, security, help) | — | 🟡 |
| `collapsible` groups | — | ❌ |
| `entryFormat` (placeholder / format hint) | — | ❌ |
| `hidden` (SDC, never shown but carried in the response) | `computedProperties.hidden: 'return true'` | ✅ |
| `keyboard`, `optionExclusive` (e.g. "none of the above" clears the others) | — | ❌ |
| Translations: `translation` extension on each string, by language | TranslationTable keyed by the source string | 🟡 must be re-keyed |
| `item.text` with a `rendering-xhtml` image, `itemMedia` / `answerMedia` (R5+ SDC) | — | ❌ |

## 5. The reverse gap: icure-form features with no Questionnaire counterpart

These matter if Forms are ever exported as Questionnaires, and they bound what an imported Questionnaire can use.

- **Schema** fields (freehand drawing on a Stencil) — closest is an `attachment`, which loses the vector model.
- **Rich text with codes** (styled text, links to codes, Suggestion palette insertion) — Questionnaire `text` answers are plain strings.
- **Token** and **items-list** fields as distinct answer shapes.
- **24-column layout** (`span`, `rowSpan`, `grows`) — SDC has `width` and `columns`, but no grid.
- **`roles`** (role-based visibility) — no counterpart; SDC has nothing role-aware.
- **Action** buttons, `delegatedEdition`, `event` / `payload` — host actions.
- **Patient-cards** renderer hints (`standalone`, `samePage`) — SDC `page` is the closest.
- **`hideEmptyFields`** / **`alwaysVisible`** — read-only review behaviour, no counterpart.
- **Versioned, multi-language answers** — a Service keeps a version history and content per language; a QuestionnaireResponse has one answer value per item.

## 6. Highlight: what cannot be rendered today

Grouped by how much work closing them takes, from structural to cosmetic:

1. **Expression language.** Every non-trivial SDC Questionnaire (calculated scores, conditional answer lists, population) relies on FHIRPath. The formula engine only runs JavaScript. Without a FHIRPath evaluator, only the declarative subset (`enableWhen`, `required`, min/max…) can be translated.
2. **Output model.** Questionnaires produce QuestionnaireResponses and extract FHIR resources. icure-form writes Services into a Contact. Population from FHIR data and extraction to FHIR resources have no equivalent.
3. **Questions with child items** — a question carrying its own sub-questions (the most common SDC "follow-up" pattern).
4. **Inline repeating groups** with `minOccurs`/`maxOccurs`, and repeating answers for every type.
5. **Answer types**: `attachment`, `reference`, `optionsOrType` open choice, partial dates, a unit picker for quantities.
6. **Controls and layout**: slider, spinner, matrix tables (`gtable`/`grid`), collapsible groups, help/flyover popovers, `optionExclusive`, `entryFormat`, rich (xhtml/markdown) question text and media.
7. **Adaptive questionnaires** and **signatures**.

## 7. Decisions (grilling session, 2026-12-01)

Glossary terms are in `CONTEXT.md`; the architecture is recorded in `code-docs/adr/0002-fhir-questionnaire-as-converted-source-format.md`.

1. **Adapter.** A Questionnaire is converted into a Form at load; nothing renders it directly.
2. **Answers are Services** in a Contact, as for YAML forms. A QuestionnaireResponse generated from the Services is a possible later feature. FHIR population and extraction are out of scope.
3. **Identity.** `linkId` identifies an item's answers, through a tag on the Service; the question text, in `Questionnaire.language`, is the readable Service label; `item.code` becomes Field tags.
4. **Formulas** reference items by `linkId`: the bridge resolves a formula variable by `linkId` tag as well as by label, and change notifications carry the `linkId`. A `linkId` equal to another Field's label is refused.
5. **Gaps.** Presentation gaps load and are reported; Meaning gaps refuse the Questionnaire unless the host asks for lenient loading. The conversion returns `{ form, report }`.
6. **FHIRPath** is translated into JavaScript formulas for a growing subset (answer lookup by linkId, `exists`/`empty`, comparisons, `iif`, boolean logic, arithmetic, `sum`, `count`, ordinal weights, `%resource`/`%context`/variables). Anything else is a Meaning gap.
7. **Questions with child items** become a borderless Group (question first, then children). A repeating question with children is converted as a repeating group (decision 8).
8. **Repeating groups** become single-template Subforms, with new minimum and maximum instance counts. A repeating question whose type cannot hold several answers becomes a single-Field Subform. Prerequisite: "Add" on a single-template Subform adds directly (today it always opens the template menu, `form-selection-button.ts`).
9. **ValueSets.** A contained ValueSet listing its codes becomes an inline codification; any other ValueSet is passed by canonical URL to the host's options provider and listed in the report.
10. **Answer types.** Converted when the Form records them correctly: integer and url with validators, quantity unit options as a validator on the typed unit, partial dates. Meaning gaps: attachment, reference, `optionsOrType`. `optionExclusive` becomes a validator.
   - **Prerequisite — partial dates in the date field.** The stored convention (`2024`/`20240000`, `202403`/`20240300`) exists, but the date field cannot show it: `20240300` and `20240000` throw `Invalid time value`, `2024` and `202403` display as `01/01/1970` (`anyDateToDate` + `format`), and entry only accepts a full `dd/MM/yyyy` (`extractDatePrimitive`). This is an existing bug, independent of FHIR.
11. **FHIR versions.** R4 is normalised to the R5/R6 shape before conversion; R5 and R6 are read directly.
12. **API.** `formFromQuestionnaire(questionnaire, { lenient })` in this library, generic layer, plain FHIR JSON, no FHIR SDK dependency. The host renders the returned Form and may store it.
13. **Authority.** The Questionnaire is authoritative; the converted Form is regenerated, never hand-edited.
14. **Launch context** entries become host formula-context entries of the same name, supplied by the host as FHIR JSON and listed in the report. A missing one reads as unknown data.
15. **Translations** are keyed by source text in the Translation table; option labels go to the codes' per-language labels. Conflicting translations of one source text are a Presentation gap.
16. **First version scope:** the converter and its prerequisites (linkId matching in the bridge, Subform min/max and single-template Add, partial dates in the date field, the first FHIRPath subset, `page` → card boundaries), plus **Help, Flyover and Prompt as native Field features** for every Form. Matrix questions next; slider and the other controls on demand.
17. **Help / Flyover / Prompt.** Help behind an (i) button next to the label, in every renderer and in read-only display. Flyover on hover or keyboard focus, and from the same (i) button on devices without hover. Prompt inside an empty field, never stored, hidden in read-only display. Help and Flyover are linked to the field as its accessible description.
