# ADR 0002: A FHIR Questionnaire is a source format converted into a Form, never a second form model

- Status: accepted
- Date: 2026-12-01
- Related: [Gap analysis](../../plans/fhir-questionnaire-gap-analysis.md), CONTEXT.md "Questionnaire", "linkId", "Meaning gap"

## Decision

FHIR Questionnaires (R4, R5, R6 with SDC) are supported by converting them into the existing Form model when they are loaded. Renderers, formulas and the values container only ever see a Form. Answers are stored as Services in a Contact, exactly as for a YAML form, not as a QuestionnaireResponse. The Questionnaire stays the authoritative definition: the converted Form is regenerated, never edited. An item's answers are identified by its `linkId` (a tag on the Service, also resolvable as a formula variable), while the question text is kept as the Service label for readability. SDC FHIRPath expressions are translated into the Form's JavaScript formulas for a defined subset; anything the conversion cannot express that changes what is asked or recorded refuses the Questionnaire unless the host loads it leniently.

## Alternatives considered

- **Render the Questionnaire natively** as a second form model. Rejected: every renderer feature (grid, cards, hide-empty, roles, suggestions) would have to be implemented twice, and gaps closed for Questionnaires would not benefit YAML forms.
- **Store a QuestionnaireResponse** instead of, or besides, Services. Rejected for now: versioning, per-language content, codes, emptiness and the iCure bridge all work on Services. A QuestionnaireResponse can later be generated from the Services.
- **Embed a full FHIRPath engine** in the formula sandbox. Rejected for now: bundle size inside QuickJS, a QuestionnaireResponse rebuilt on every evaluation, and loss of fine-grained dependency tracking. Remains the fallback if Questionnaires rely on FHIRPath beyond the subset.
- **Identify answers by question text**, as YAML forms do. Rejected: rewording or translating a question would orphan its answers, and texts repeat within a Questionnaire.

## Consequences

- Conversion is lossy and one-way: a Form converted from a Questionnaire cannot be exported back to the same Questionnaire, and iCure-only enrichments (grid spans, roles, card hints) cannot be added to it. Authors who need them write YAML.
- Every Questionnaire construct the Form cannot express is either a Presentation gap (loads, listed in the Conversion report) or a Meaning gap (refused unless lenient). Closing a gap means adding a feature to the Form model, which YAML forms gain too.
- The iCure bridge gains a second way to match a Field to its Services (by `linkId` tag) and to name a formula variable, and change notifications carry the `linkId`. A `linkId` that equals another Field's label is refused at conversion.
- Formulas converted from a Questionnaire read a launch context (patient, encounter, user) from the host's formula context, which the host must supply in FHIR form.
