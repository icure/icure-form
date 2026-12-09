# CONTEXT

Glossary of domain terms used across this codebase. Definitions here are the canonical meaning; if a discussion uses a term differently, the disagreement is real and needs to be resolved against this file.

Only terms meaningful to domain experts (clinicians, form authors, integrators) appear here. Implementation-level abstractions (class names, file paths, module structure) do not.

## Form authoring

**Form** — A YAML/JSON definition of an Electronic Health Record questionnaire. Composed of Sections, Groups, Subforms, and Fields. Authored once, rendered by any of the available renderers.

**Questionnaire** — A FHIR Questionnaire resource (R4, R5 or R6, with the SDC extensions) used as an alternative source format for a Form, besides YAML/JSON. It is converted into a Form when loaded and is never rendered directly: whatever the conversion cannot express is not available to the clinician or the patient. Answers are stored exactly as for any other Form, not as a QuestionnaireResponse. The Questionnaire stays the authoritative definition: the Form derived from it is regenerated when the Questionnaire changes or when more of it can be converted, and is never edited by hand.

**linkId** — The identifier of a Questionnaire item, unique within its Questionnaire. It is what identifies the answers to the item: they are found by their linkId, never by the question text, so rewording or translating a question keeps its answers. The question text is kept alongside, only so that the answers read well wherever they are shown.

**Conversion report** — What loading a Questionnaire returns besides the Form: every construct of the Questionnaire that the Form does not reproduce exactly, each classified as a Presentation gap or a Meaning gap, and the ValueSets whose answers the host must supply. A ValueSet that the Questionnaire lists code by code becomes part of the Form; any other ValueSet is the host's to resolve, like any other list of options.

**Presentation gap** — A Questionnaire construct that changes only how a question looks, such as a slider shown as a number field, a matrix table shown as groups of radio buttons, or a help popover shown as a label. The Questionnaire still loads; the gap is listed in the Conversion report.

**Meaning gap** — A Questionnaire construct that changes what is asked or what is recorded: a condition, a calculation, a constraint, an answer list computed from other answers, an answer type the Form cannot hold. A Questionnaire with a Meaning gap is refused, unless the host asked for Lenient loading.

**FHIRPath subset** — The FHIRPath expressions of a Questionnaire that loading turns into the Form's own formulas: looking up answers by linkId, testing whether an answer exists, comparisons, conditionals, boolean logic, arithmetic, sums and counts, ordinal weights, and the variables a Questionnaire declares. An expression outside the subset is a Meaning gap. The subset grows over time; a Questionnaire refused today may load later.

**Launch context** — The records a Questionnaire expects to receive when it is opened: the patient, the encounter, the user, the location. The host supplies each one, in FHIR form, under the name the Questionnaire gives it; the Conversion report lists the ones it expects. A launch context the host does not supply reads as unknown data: the conditions and calculations that use it behave as if the information were missing.

**Lenient loading** — An option of the host when loading a Questionnaire: Meaning gaps are dropped instead of refusing the Questionnaire, and listed in the Conversion report. For previews and authors who accept the loss.

**Section** — Top-level grouping within a Form. Has a title, an ordered list of children (Fields, Groups, Subforms), optional description and keywords.

**Group** — A recursive container of Fields, nested Groups, and Subforms. Has a title, layout hints (`span`, `borderless`), and optional computed properties. Groups can nest arbitrarily within a Section or within another Group.

**Subform** — A Form embedded inside another Form by reference. Allows reusing form fragments (e.g., a shared demographic block) across multiple Forms. The user adds and removes instances of it, each holding its own answers; a minimum and a maximum number of instances may be set. A repeating group of a Questionnaire becomes a Subform.

**Field** — A leaf question. Has a label, a type (Text, Number, Measure, Date, Time, DateTime, Dropdown, Radio, Checkbox, Token, ItemsList, Schema, Label, Button), optional validators, optional computed properties, and optional value schema (for Text fields).

**Help** — Explanatory text attached to a Field, shown on demand from an (i) button next to the label: how to answer, what the question means. Behaves the same in every renderer and in read-only display. Translated like the label. Available to every Form, and what a Questionnaire's help items become.

**Flyover** — A short text attached to a Field's label, shown while the pointer rests on the label or the Field has keyboard focus. On a device without hover, such as a phone, it is shown from an (i) button next to the label instead, the same button as the Help when the Field has both. Translated like the label. What a Questionnaire's flyover items become.

**Prompt** — A hint shown inside a Field while it holds no answer, such as "e.g. 72 kg"; it disappears as soon as something is entered and is never stored. Not shown in read-only display. What a Questionnaire's prompt items become.

**Schema** (clinical schema) — A Field whose answer is a freehand drawing over a Stencil: the clinician marks a lesion on a body outline, a face, a cervix. The answer is a vector drawing (strokes in the Stencil's own coordinates), never an image, so it looks the same at any size and stays small. A drawing with no strokes is no answer. Drawn with a pointer — mouse, finger or pen — and therefore the one answer that cannot be given from the keyboard.

**Stencil** — The background image a Schema is drawn on, such as a body outline or a face. A Field names its Stencils by id; the host application owns the images (they are licensed content) and resolves the ids, or the form author declares a Stencil inline. A drawing records the Stencil it was made on, and its size is the drawing's coordinate space, so changing the Stencil of a drawing starts it over. A Stencil the host cannot resolve leaves a blank canvas.

**Computed property** — A sandboxed expression on a Field/Group/Section that evaluates at render time against current form values. Common uses: `hidden`, `readonly`, `span`. Re-evaluated whenever dependent values change.

**Validator** — `{ validation: string, message: string }` on a Field. The expression evaluates against form values; truthy means invalid; the message surfaces to the user. Multiple validators per Field are conjunctive.

**Cross-card validator** — In patient-cards rendering only: a validator whose expression depends on Fields that appear on a later card than the validator's own Field. Cannot be evaluated until those later cards are answered; deferred to the review card.

## Rendering

**Renderer** — A strategy for translating a Form into Lit templates. The `<icure-form>` element dispatches to one renderer per render pass, selected by its `renderer` prop. Today: `form` (clinician-dense layout) and `patient-cards` (patient-friendly card sequence).

**Empty field** — A Field that holds no displayable answer. A Field is empty when it has no stored value at all, or when every stored value's most recent version has no codes and no non-blank primitive in any language. Non-blank means: a string with non-whitespace characters, a defined number, boolean or timestamp, a measure with a numeric value (a unit alone does not count), a compound with at least one non-blank member, a Schema drawing with at least one stroke. Preserved-but-invalid date or time text is a non-blank string, so such a Field is not empty. Language is not considered: an answer written in one language keeps the Field non-empty for a viewer in another. Label and action Fields carry no answer and are outside this definition.

**Patient renderer** / **patient-cards renderer** — The renderer that presents a Form to a patient as a linear sequence of Typeform-style cards. Optimized for pre-visit intake.

**Card** (patient-cards only) — A single screen presented to the patient. Contains at most `questionsPerCard` interactive Fields (default 1). Labels and read-only display Fields can additionally appear on the card but do not count toward the limit.

**Auto-flatten** — The algorithm by which the patient renderer turns a Form's Section/Group/Subform/Field tree into a flat linear sequence of Cards. Walks the tree depth-first, skips elements hidden by `roles` or by computed `hidden`, recurses transparently into Subforms, and chunks interactive Fields into Cards of size ≤ `questionsPerCard`.

**Welcome card** — The first card the patient sees. Shows the Form title and `description`. Patient presses Start to enter the question sequence. Not counted in progress.

**Review card** — Penultimate card. Shows all answers grouped by Section, each with an edit-jump back to its source card. Surfaces any cross-card validation failures. Not counted in progress.

**Confirmation card** — Final card, shown after submit. Renders a thank-you and any host-app-provided next-step content. Not counted in progress.

**Auto fast-forward resume** — When a patient reopens a partially-filled Form, the patient renderer plays through the card sequence, auto-advancing past Cards whose Fields are all answered and validating, stopping at the first unanswered or invalid card (or at the review card if all are complete). No explicit "current card" persistence; position is derived from data.

**Stay semantics** (back-edit) — When the patient goes back, edits a value, and presses Continue, downstream Cards keep their previously-entered values. Visibility/conditional re-evaluation happens; data preservation is unconditional.

## Read-only review

**`hideEmptyFields`** — A `<icure-form>` display prop set by the host, sibling of `readonly` and `displayMetadata`. Never stored in the Form definition. Honoured only while `readonly` is `true`; ignored otherwise. When active, the `form` and `form:tab` renderers omit every Empty field and cascade upward: a Group with no surviving content is dropped together with its labels and buttons, a Subform instance with no surviving content is dropped and the Subform heading goes when no instance survives, in the plain `form` layout a Section with no surviving content is dropped. In `form:tab` every Section keeps its tab and an all-empty active tab shows an empty page, because an inactive Section is never evaluated. Surviving content is a non-empty Field or an element marked `alwaysVisible`. When nothing survives in plain `form`, the form renders nothing and emits no signal. The card renderer does not honour it.

**`alwaysVisible`** — Optional authored boolean on a Field, Group, Subform, or Section, stored in the Form definition. On Field, Group, and Subform it may also be a Computed property (`computedProperties.alwaysVisible`), evaluated at render time like `hidden`; Section is static only. The author's exception to `hideEmptyFields`: an `alwaysVisible` Empty field renders as a blank read-only box; an `alwaysVisible` container with no surviving content renders its title only. Either counts as surviving content, so its ancestors and tab stay. It does not override `roles` or computed `hidden`: an element those rules hide stays hidden. Has no effect when `hideEmptyFields` is inactive.

## Patient-facing schema

**`roles`** — Optional list of viewer roles on a Section, Group, Subform, or Field, matched against the `role` the host passes to the renderer. Omitted means visible to every role; an empty list means visible to nobody; otherwise visible only when the active role is listed. Cascades: hiding a container hides its whole subtree. Honoured by both renderers. Replaces the former `hiddenForPatient` flag, which is no longer parsed.

**`questionsPerCard`** — A patient-cards renderer prop (not a Form-model property). Controls how many interactive Fields fit on one Card. Default `1`. `2` allowed.

## Patient intake deployment

**Pre-visit intake** — The canonical patient-cards use case: the clinician shares a link with a patient before an appointment; the patient fills out a one-shot questionnaire; the clinician reviews the submission ahead of or during the visit. Distinct from longitudinal self-monitoring, post-visit summary, and full patient-as-DataOwner editing — none of which are supported by patient-cards.

**Token-scoped bounded delegation** — The canonical (recommended but not enforced) authentication pattern for patient intake. The clinician's system generates a short-lived link containing a token; the token resolves to a `User` holding a `SecureDelegation` permitting write access to a single target `Contact` (the intake submission) for a bounded time window. Patient never authenticates beyond clicking the link; link expires after submit or after timeout. Renderer itself is agnostic to this mechanism.

## Suggestions

**Suggestion** — An item proposed to the clinician in response to a search: typically a code from a codification (ICD-10, ICPC-2, a custom entity list), carrying per-language Labels, an optional per-language Insertion, and the search terms it answers. Suggestions are produced by a Suggestion provider and consumed by a suggestion surface.

**Insertion** — What selecting a Suggestion produces, as opposed to what it displayed: the text that replaces the typed words in a Text field, or the value a Dropdown stores. Per-language, and optional — a Suggestion that omits it inserts its Label. Distinct from the Label because the two serve different readers: a palette row may read *Predominantly allergic asthma* while the record receives *J45.0*.

**Wildcard language** — The key `'*'` in a Suggestion's Label or Insertion map, matching any language. An exact language key always wins over it. It is how a provider serves content that has no translation to give — a person's name, a bare code number — without repeating it under every language.

**Suggestion provider** — A host-application-supplied asynchronous function that answers a search with Suggestions. The host owns the search semantics (accent folding, prefix matching, synonyms, code-number lookup); the library never re-implements matching. Three providers exist: the text suggestion provider (feeds the Suggestion palette), the options provider (feeds the Dropdown popover), and the owners provider (feeds the owner picker). All three are set once on the form element; the text suggestion provider (and its companion links provider) only reaches the fields that opt in — a field declaring codifications, or flagged `suggestions: true` / `links: true` by the form author.

**Suggestion palette** — The floating autocomplete list that appears under a Text or Token field while the clinician types. The search is the last few words typed in the field itself; there is no separate search box. Keyboard-first: Tab focuses the list, ↑/↓ move through the visible rows, →/← expand/collapse a hierarchical suggestion (← on a child returns to its parent), Enter selects. Rows, chevrons and "N more" rows are also clickable. Selecting a Suggestion — at any depth — replaces the typed words with the Suggestion's Insertion, linked to its code.

**Dropdown popover** — The options menu of a Dropdown field. Contains a search box that filters the options as the clinician types. Rows read the option's Label; selecting one sets the field's code and stores its Insertion as the value.

**Hierarchical suggestion** — A Suggestion that carries child Suggestions, to arbitrary depth (children may themselves have children, mirroring codifications such as ICD-10 chapter → block → category → subcategory). The whole subtree is returned by the provider together with the root (no lazy loading of children). Any node — root, intermediate, or leaf — can be selected. Supported on the Suggestion palette and the Dropdown popover; not on the owner picker. Only host Suggestion providers produce hierarchies; the inline `codifications` a form author declares in the form YAML remain flat.

**Match marker** — A flag set by the Suggestion provider on each Suggestion it returns, stating whether that Suggestion *itself* matched the search — as opposed to being present only because a descendant matched. The marker is the sole source of truth for the auto-expand and hide-siblings behaviour of hierarchical suggestions. Rules are recursive: a node is shown expanded iff some node in its subtree carries the marker; inside an expanded node, a child is hidden iff neither it nor any of its descendants carries the marker; a marked node with no marked descendant is shown collapsed.

**Chevron** — The binary expand/collapse control shown in front of a hierarchical suggestion that has children. Its two states are *expanded* and *collapsed*; whether an expanded node's children are filtered is derived from the Match markers, never from the chevron.

**"N more" row** — The trailing row of an expanded hierarchical suggestion when some of its children are hidden by the Match marker filter. Shows the count of hidden children; activating it reveals them for that node until the search changes. It is the only way to reach non-matching siblings without changing the search.

## Values

**Partial date** — A date known only to the year or to the month. Stored as the year alone or padded with zeros (`2024` or `20240000`), or as year and month alone or padded (`202403` or `20240300`). A valid answer wherever a date is asked.

**Answer type gap** — An answer type is converted from a Questionnaire when the Form records it correctly, even if entering it is less convenient (a unit typed rather than picked, but checked against the allowed units). When the Form cannot record it correctly — file attachments, references to other records, "an option or a typed value" — it is a Meaning gap until a dedicated feature exists.

**Language fallback** — What a field displays when its stored value has no content in the form's language, e.g. a form filled in French reopened in Dutch. Set once on the form element (`languageFallback`): none (the default — the field looks empty), any language, or one named language. Content under the Wildcard language `'*'` is not a fallback: it matches every language and is always shown. It concerns text only: numbers, measures, dates, booleans and code selections read the same in every language and always fall back. It never changes what is written — an edit made in Dutch adds the Dutch content and keeps the French.

**Content language** — The key of a value's content that fields display and save, set once on the form element (`contentLanguage`). It defaults to the form's language, but may differ from it: a Dutch interface can read and write content shared by every language, under the Wildcard language `'*'`. The language picked in a field's metadata bar to edit a translation overrides it for that field. The Language fallback applies on top of it.

**Clearing other languages** — An option of the form element (`clearOtherLanguagesOnModify`): saving a value erases the content its service holds under every other key, other languages and `'*'` included, because the saved value makes it obsolete. Without it, saving adds or replaces one language and keeps the others.
