# TechUnifed Human Intelligence (THI)

## Status
Architecture and implementation record. The first THI workspace and Phase 1 metadata/API foundation have been added to the application branch. The database migration still requires application to the target Supabase project before the workspace can persist records. EEG/EMG hardware is not connected, signal processing is not implemented, and no clinical capability is claimed.

## Product intent
THI is an optional research and human-signal intelligence vertical within TechUnifedAIOS. It will ingest consented measurements from compatible third-party EEG and EMG devices, preserve source metadata and signal provenance, support signal-quality review, and present carefully bounded descriptive analysis.

The first release is software-first. Device manufacturing is out of scope until interoperability, safety, privacy, and demand are validated.

## Scope boundaries

### Initial modalities
- EEG: scalp-recorded electrical potential measurements.
- Surface EMG (sEMG): electrical activity measured at the skin over selected muscles.
- Future optional modalities (not first release): ECG/heart-rate, inertial movement, respiration, and sleep-device summaries.

### Appropriate early use cases
- Research data collection and review.
- Rehabilitation and sports-science workflows under qualified human supervision.
- Signal-quality inspection and longitudinal descriptive summaries.
- Human-computer interaction experiments with explicit participant consent.

### Excluded claims and uses
- No diagnosis, treatment recommendation, or medical-device claim.
- No inference of thoughts, intent, truthfulness, intelligence, personality, or emotion from EEG/EMG.
- No employee surveillance, productivity scoring, hiring/firing decisions, insurance decisions, or consequential profiling.
- No automated clinical decisions or autonomous interventions.
- No synthetic or fabricated physiological data presented as measured data.

## Architecture
1. **Device adapters** — provider-specific connectors behind a stable internal interface. Each adapter declares supported device/model, firmware, transport, channel layout, sample rate, units, timestamps, and known limitations.
2. **Consent and session control** — record participant consent, purpose, protocol, operator, permitted use, retention schedule, and withdrawal state before acquisition or import.
3. **Secure ingestion** — authenticated upload/stream handoff; validate payload size, channel metadata, units, timestamps, and schema. Never trust client-supplied organization or participant ownership.
4. **Raw signal storage** — encrypted, private object storage with organization/participant/session-scoped access. Store immutable source files and cryptographic checksums; keep raw data separate from derived features.
5. **Signal quality and preprocessing** — versioned pipelines for missing samples, clipping, drift, mains interference, movement artefacts, and channel quality. Preserve raw data and record every transformation.
6. **Feature extraction** — modality-specific, versioned feature sets. EEG features and EMG features remain distinct; cross-modal analysis is permitted only when timestamps and protocol support it.
7. **Analysis and review** — descriptive results with confidence/quality flags, provenance, limitations, and human review. No diagnostic labels in the first release.
8. **Audit and governance** — append-only access and processing events; role-based access; consent checks on every read/export/processing action.

## Core domain objects (proposed)
- thi_participants: pseudonymous participant reference, organization scope, status, and consent linkage. Avoid names and direct identifiers where possible.
- thi_consents: purpose, protocol, notice/version, consent timestamp, withdrawal timestamp, permitted processing, retention rule.
- thi_devices: device vendor/model, modality, firmware, adapter version, calibration/validation metadata.
- thi_sessions: participant, device, protocol, operator, start/end timestamps, acquisition metadata, session state.
- thi_signal_assets: private storage key, modality, format, checksum, channel map, sample rate, units, duration, and source metadata.
- thi_processing_runs: pipeline name/version, parameters, input checksum, status, quality flags, and output references.
- thi_feature_sets: derived feature payload, schema/version, time window, and quality/provenance references.
- thi_audit_events: actor, organization, action, target, purpose, timestamp, and correlation ID.

All organization-owned rows must use organization-scoped authorization. Raw signal objects must be private. A service-role key must never be exposed to the browser. Retention and deletion workflows must include both database metadata and object storage.

## Data and signal requirements
- Preserve original device timestamps and record clock source/time zone where applicable.
- Store sampling frequency, channel labels/order, physical units, reference/ground configuration where supplied, filter settings, device model/firmware, and acquisition protocol.
- Validate EEG and EMG payloads independently; never assume one modality's channel semantics or units apply to the other.
- Record dropped samples, saturation/clipping, disconnected channels, and artefact annotations.
- Derived outputs must identify exact source assets and pipeline versions.
- Do not interpret a missing measurement as a zero measurement.
- Do not combine signals unless synchronization error is measured and within the protocol's accepted tolerance.

## Security, privacy, and ethics
Physiological recordings are highly sensitive personal data. Build for explicit informed consent, purpose limitation, data minimization, encryption in transit and at rest, least-privilege access, private storage, export controls, access logging, deletion/retention workflows, and participant withdrawal. Use pseudonymous participant IDs and keep identity mapping separately protected.

Organization membership alone must not grant access to participant-level recordings. Access should require a specifically assigned THI role and a valid consent/purpose check. Never use physiological data to monitor workers or make employment decisions. Before collecting real participant data, obtain appropriate legal/privacy review and research ethics approval where applicable.

## Delivery phases

### Phase 0 — architecture and governance
- Confirm product scope, permitted use cases, data controller/processor responsibilities, consent model, retention rules, and role matrix.
- Select one EEG device and one sEMG device for interoperability evaluation.
- No database migration or production UI until the security and data model are reviewed.

### Phase 1 — secure research metadata foundation (implementation in progress)
- Added organization-scoped metadata tables for explicit THI role assignments, pseudonymous participants, consent records, device registry, research sessions, and append-only audit events.
- Added role-gated row-level security and server API actions for participant registration, consent recording/withdrawal, device registration, and consent-bound session creation.
- Raw signal object storage, file uploads, and live acquisition remain disabled until a dedicated private-storage workflow is implemented.
- Apply the migration to the target Supabase project, then run cross-organization isolation, role matrix, consent withdrawal, and audit tests before enabling real participant records.

### Phase 2 — import-first device adapters
- Implement one supported file import format per selected device.
- Validate metadata and payloads; preserve raw files and checksums.
- Add a signal-quality review page; do not claim live streaming yet.

### Phase 3 — validated signal processing
- Add reproducible, versioned EEG and EMG preprocessing and feature extraction.
- Validate outputs against documented reference datasets and qualified reviewers.
- Display quality limitations and provenance beside every result.

### Phase 4 — controlled live acquisition
- Only after device SDK/licensing and security review, add supported live acquisition.
- Include reconnect, buffering, clock synchronization, partial-session handling, and safe stop.
- Pilot with consenting participants under an approved protocol.

### Phase 5 — cross-modal research
- Combine EEG/EMG and optional sensors only where synchronization, protocol, and validation support it.
- Keep outputs descriptive and research-oriented unless separately validated and cleared for a regulated use.

## Acceptance criteria for the first usable release
- No real participant data can be ingested without a valid consent record and authorized purpose.
- Organization A cannot read Organization B's participants, sessions, assets, or derived features.
- Raw signal objects are private and access is authorized server-side.
- Every derived result links to source checksum, adapter version, pipeline version, and quality flags.
- EEG and EMG data validation are modality-specific.
- Withdrawal and retention workflows cover both database records and stored objects.
- UI labels synthetic fixtures clearly and never presents them as live device measurements.
- No diagnosis, emotion, intent, or employee-performance claims appear in the product.

## Technical direction
Keep the application layer in the existing Next.js/TypeScript stack. Device acquisition and heavier numerical signal processing may require a separately deployed processing service later; do not add a Python runtime or new infrastructure until a selected device format and validated processing need justify it. Use typed adapter contracts so the core application remains vendor-independent.

## Immediate next step
Apply the reviewed Phase 1 migration to the target Supabase project, validate the role and consent boundaries with test accounts, and select one EEG and one surface EMG device for interoperability evaluation. Do not upload real physiological recordings until private object storage, upload validation, retention, deletion, and access logging are implemented and tested.
