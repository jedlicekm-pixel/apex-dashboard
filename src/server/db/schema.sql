-- ===========================================================================
-- apex-dashboard — target relational schema (Phase 1 artefact)
-- ===========================================================================
--
-- STATUS: NOT EXECUTED. This file is the specification a future database
-- adapter must satisfy. Phase 1 ships no database: the active project had none
-- (audited), picking an engine depends on an unresolved hosting decision, and
-- this phase is explicitly forbidden from running data migrations or backfills.
-- The constraints below are enforced today by the in-memory reference
-- implementation in src/server/repositories/in-memory.ts, so the business rules
-- are already executable and tested.
--
-- Dialect: PostgreSQL. Portable enough to translate to SQLite if the deployment
-- turns out to be single-node.
--
-- The two invariants that matter most:
--   1. UNIQUE (company_id, brand_id) on brand_lead — one opportunity per
--      company × brand.
--   2. lead_event is append-only — enforced by a trigger, not by convention.
-- ===========================================================================

-- --------------------------------------------------------------------------
-- Brands and people
-- --------------------------------------------------------------------------

CREATE TABLE brand (
    id                  TEXT PRIMARY KEY,             -- 'effitex' | 'replion' | 'eniq' | 'speekly'
    slug                TEXT NOT NULL UNIQUE,
    display_name        TEXT NOT NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    -- NULL = outreach has not started. Lets a zero be read as "not started"
    -- rather than "failing" (Eniq and Speekly are in exactly that position).
    outreach_started_on DATE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE person (
    id           TEXT PRIMARY KEY,                    -- stable slug, e.g. 'mikeska'
    first_name   TEXT NOT NULL,
    last_name    TEXT NOT NULL,
    is_active    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Many-to-many on purpose: one person may work for several brands later.
-- Nothing may assume "one person = exactly one brand".
CREATE TABLE brand_membership (
    id         BIGSERIAL PRIMARY KEY,
    person_id  TEXT NOT NULL REFERENCES person(id),
    brand_id   TEXT NOT NULL REFERENCES brand(id),
    role       TEXT NOT NULL DEFAULT 'outreach',
    is_active  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT brand_membership_unique UNIQUE (person_id, brand_id)
);

CREATE INDEX brand_membership_brand_idx  ON brand_membership (brand_id);
CREATE INDEX brand_membership_person_idx ON brand_membership (person_id);

-- --------------------------------------------------------------------------
-- Mailboxes
-- --------------------------------------------------------------------------
-- email_address is nullable: an unconfigured mailbox is recorded as NULL and
-- reported as missing configuration. It is NEVER derived from a person's name,
-- a brand name or a sheet title.
-- credentials_ref holds the NAME of an environment variable — never a secret.

CREATE TABLE mailbox (
    id              TEXT PRIMARY KEY,
    brand_id        TEXT NOT NULL REFERENCES brand(id),
    owner_id        TEXT NOT NULL REFERENCES person(id),
    email_address   TEXT,
    provider        TEXT NOT NULL DEFAULT 'UNKNOWN',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    credentials_ref TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT mailbox_provider_check
        CHECK (provider IN ('IMAP_SMTP', 'GMAIL', 'OUTLOOK', 'UNKNOWN'))
);

CREATE INDEX mailbox_brand_idx ON mailbox (brand_id);
CREATE UNIQUE INDEX mailbox_address_unique
    ON mailbox (lower(email_address)) WHERE email_address IS NOT NULL;

-- --------------------------------------------------------------------------
-- Company / contact / brand lead
-- --------------------------------------------------------------------------

-- PHASE 1.1: `company` is an OUTREACH TARGET (a business account), not
-- necessarily a legal entity. Four Clarion hotels on one domain are four rows
-- here. `organization_domain` groups siblings for reporting and must NEVER be
-- used as a merge key.
CREATE TABLE company (
    id                  TEXT PRIMARY KEY,
    display_name        TEXT NOT NULL,
    normalized_name     TEXT NOT NULL,
    website             TEXT,
    primary_domain      TEXT,
    organization_domain TEXT,
    -- Deterministic identity. Only "domain + name" yields a mergeable key;
    -- weaker signals get a row-unique key so ambiguous rows never collapse.
    identity_key        TEXT NOT NULL,
    origin              TEXT NOT NULL DEFAULT 'UNKNOWN',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT company_identity_key_unique UNIQUE (identity_key)
);

CREATE INDEX company_normalized_name_idx ON company (normalized_name);
CREATE INDEX company_primary_domain_idx  ON company (primary_domain)
    WHERE primary_domain IS NOT NULL;
-- Supports "show me every account under this organisation" without merging.
CREATE INDEX company_organization_domain_idx ON company (organization_domain)
    WHERE organization_domain IS NOT NULL;

-- Contacts hang off the company, not off the brand lead, so a company worked
-- by several brands does not get duplicated contact rows.
CREATE TABLE contact (
    id               TEXT PRIMARY KEY,
    company_id       TEXT NOT NULL REFERENCES company(id),
    first_name       TEXT,
    last_name        TEXT,
    email            TEXT,
    normalized_email TEXT,
    phone            TEXT,
    job_title        TEXT,
    origin           TEXT NOT NULL DEFAULT 'UNKNOWN',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX contact_company_idx ON contact (company_id);
CREATE UNIQUE INDEX contact_normalized_email_unique
    ON contact (normalized_email) WHERE normalized_email IS NOT NULL;

CREATE TABLE brand_lead (
    id                 TEXT PRIMARY KEY,
    company_id         TEXT NOT NULL REFERENCES company(id),
    brand_id           TEXT NOT NULL REFERENCES brand(id),
    owner_id           TEXT REFERENCES person(id),
    status             TEXT NOT NULL DEFAULT 'NEW',
    primary_contact_id TEXT REFERENCES contact(id),
    source             TEXT NOT NULL DEFAULT 'unknown',
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- THE core constraint: one commercial opportunity per company × brand.
    -- Decathlon approached by Effitex and by Eniq = 1 company, 2 brand leads.
    CONSTRAINT brand_lead_company_brand_unique UNIQUE (company_id, brand_id),

    CONSTRAINT brand_lead_status_check CHECK (status IN (
        'NEW', 'CONTACTED', 'REPLIED', 'INTERESTED',
        'MEETING_BOOKED', 'MEETING_HELD', 'CLIENT_WON', 'CLIENT_LOST',
        'INVALID_LEAD', 'DO_NOT_SEND', 'DO_NOT_CONTACT'
    ))
);

CREATE INDEX brand_lead_brand_idx  ON brand_lead (brand_id);
CREATE INDEX brand_lead_owner_idx  ON brand_lead (owner_id);
CREATE INDEX brand_lead_status_idx ON brand_lead (brand_id, status);

-- --------------------------------------------------------------------------
-- Campaigns and messages
-- --------------------------------------------------------------------------

CREATE TABLE campaign (
    id         TEXT PRIMARY KEY,
    brand_id   TEXT NOT NULL REFERENCES brand(id),
    mailbox_id TEXT NOT NULL REFERENCES mailbox(id),
    owner_id   TEXT REFERENCES person(id),
    name       TEXT NOT NULL,
    status     TEXT NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT campaign_status_check
        CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'))
);

CREATE INDEX campaign_brand_idx ON campaign (brand_id);

-- message_id is the RFC 5322 Message-ID WITHOUT angle brackets. It is the join
-- key that inbound In-Reply-To is matched against, so it must be unique.
CREATE TABLE sent_message (
    id              TEXT PRIMARY KEY,
    brand_id        TEXT NOT NULL REFERENCES brand(id),
    brand_lead_id   TEXT NOT NULL REFERENCES brand_lead(id),
    contact_id      TEXT REFERENCES contact(id),
    campaign_id     TEXT REFERENCES campaign(id),
    mailbox_id      TEXT NOT NULL REFERENCES mailbox(id),
    message_id      TEXT NOT NULL,
    subject         TEXT,
    sequence_step   TEXT NOT NULL,
    sent_at         TIMESTAMPTZ NOT NULL,
    delivery_status TEXT NOT NULL DEFAULT 'UNKNOWN',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT sent_message_message_id_unique UNIQUE (message_id),
    CONSTRAINT sent_message_step_check
        CHECK (sequence_step IN ('FIRST', 'SECOND', 'THIRD')),
    CONSTRAINT sent_message_delivery_check CHECK (delivery_status IN (
        'UNKNOWN', 'SENT', 'DELIVERED', 'BOUNCED', 'FAILED'
    ))
);

-- Supports the availableLead predicate: "has a FIRST message been sent?"
CREATE INDEX sent_message_lead_step_idx ON sent_message (brand_lead_id, sequence_step);
CREATE INDEX sent_message_brand_sent_at_idx ON sent_message (brand_id, sent_at);

CREATE TABLE inbound_message (
    id                     TEXT PRIMARY KEY,
    brand_id               TEXT NOT NULL REFERENCES brand(id),
    message_id             TEXT NOT NULL,
    in_reply_to            TEXT,
    -- Ordered list from the References header, oldest first.
    references_ids         TEXT[] NOT NULL DEFAULT '{}',
    from_address           TEXT,
    to_address             TEXT,
    received_at            TIMESTAMPTZ NOT NULL,
    classification         TEXT NOT NULL DEFAULT 'UNKNOWN',
    matched_sent_message_id TEXT REFERENCES sent_message(id),
    brand_lead_id          TEXT REFERENCES brand_lead(id),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT inbound_message_message_id_unique UNIQUE (message_id),
    CONSTRAINT inbound_classification_check CHECK (classification IN (
        'HUMAN_REPLY', 'AUTO_REPLY', 'OUT_OF_OFFICE',
        'BOUNCE', 'DELIVERY_FAILURE', 'SYSTEM', 'UNKNOWN'
    ))
);

CREATE INDEX inbound_message_in_reply_to_idx ON inbound_message (in_reply_to)
    WHERE in_reply_to IS NOT NULL;
CREATE INDEX inbound_message_lead_idx ON inbound_message (brand_lead_id);
CREATE INDEX inbound_message_class_idx ON inbound_message (brand_id, classification);

-- --------------------------------------------------------------------------
-- Append-only event log
-- --------------------------------------------------------------------------
-- Every reportable business fact lands here. Status columns elsewhere are
-- projections of this table, never the only record.

CREATE TABLE lead_event (
    id                 TEXT PRIMARY KEY,
    brand_id           TEXT NOT NULL REFERENCES brand(id),
    brand_lead_id      TEXT NOT NULL REFERENCES brand_lead(id),
    company_id         TEXT REFERENCES company(id),
    contact_id         TEXT REFERENCES contact(id),
    sent_message_id    TEXT REFERENCES sent_message(id),
    inbound_message_id TEXT REFERENCES inbound_message(id),
    type               TEXT NOT NULL,
    -- When it happened in the real world vs when we wrote it down. Both are
    -- needed: a meeting agreed on the phone yesterday is recorded today.
    occurred_at        TIMESTAMPTZ NOT NULL,
    recorded_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    source             TEXT NOT NULL,
    actor              TEXT NOT NULL DEFAULT 'system',
    metadata           JSONB NOT NULL DEFAULT '{}'::jsonb,
    idempotency_key    TEXT,
    corrects_event_id  TEXT REFERENCES lead_event(id),

    CONSTRAINT lead_event_type_check CHECK (type IN (
        'IMPORTED', 'CONTACTED', 'REPLIED', 'INTERESTED',
        'MEETING_BOOKED', 'MEETING_HELD', 'CLIENT_WON', 'CLIENT_LOST',
        'AUTO_REPLY', 'OUT_OF_OFFICE', 'BOUNCE', 'DELIVERY_FAILURE',
        'MARKED_INVALID', 'MARKED_DO_NOT_CONTACT', 'CORRECTION'
    )),
    -- Source is mandatory: a meeting may be booked by e-mail, phone, in person
    -- or via Calendly, and the dashboard must never imply a single channel.
    CONSTRAINT lead_event_source_check CHECK (source IN (
        'SHEETS_IMPORT', 'IMAP', 'MANUAL', 'CALENDLY', 'SYSTEM'
    )),
    CONSTRAINT lead_event_correction_check CHECK (
        (type = 'CORRECTION') = (corrects_event_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX lead_event_idempotency_unique
    ON lead_event (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX lead_event_lead_idx       ON lead_event (brand_lead_id, occurred_at);
CREATE INDEX lead_event_brand_type_idx ON lead_event (brand_id, type, occurred_at);

-- Append-only enforcement. Convention is not enough — history must be
-- structurally protected. A mistake is corrected by appending a CORRECTION
-- event that points at the original row.
CREATE OR REPLACE FUNCTION lead_event_append_only()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION
        'lead_event is append-only: % is not permitted. Append a CORRECTION event instead.',
        TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER lead_event_no_update
    BEFORE UPDATE ON lead_event
    FOR EACH ROW EXECUTE FUNCTION lead_event_append_only();

CREATE TRIGGER lead_event_no_delete
    BEFORE DELETE ON lead_event
    FOR EACH ROW EXECUTE FUNCTION lead_event_append_only();

-- --------------------------------------------------------------------------
-- Source lineage
-- --------------------------------------------------------------------------
-- Traceability from any domain row back to the exact spreadsheet cell range it
-- came from, including rows that were rejected — so any dashboard number can be
-- walked back to its origin.

-- --------------------------------------------------------------------------
-- Import runs (snapshot boundary)
-- --------------------------------------------------------------------------
-- Every read of the spreadsheet is one run. Production metrics ALWAYS come from
-- exactly one run whose status is COMPLETED — blending two reads would publish
-- a figure that was never true at any point in time.

CREATE TABLE import_run (
    id                      TEXT PRIMARY KEY,
    started_at              TIMESTAMPTZ NOT NULL,
    completed_at            TIMESTAMPTZ,
    status                  TEXT NOT NULL DEFAULT 'RUNNING',
    spreadsheet_id          TEXT NOT NULL,
    -- Runs made with different rules are not comparable, so the version travels
    -- with the data instead of being assumed.
    transform_rules_version TEXT NOT NULL,
    fetched_rows            INTEGER NOT NULL DEFAULT 0,
    valid_rows              INTEGER NOT NULL DEFAULT 0,
    rejected_rows           INTEGER NOT NULL DEFAULT 0,
    ambiguous_rows          INTEGER NOT NULL DEFAULT 0,
    error                   TEXT,
    CONSTRAINT import_run_status_check
        CHECK (status IN ('RUNNING', 'COMPLETED', 'FAILED')),
    -- A terminal run must have a completion time; a running one must not.
    CONSTRAINT import_run_completed_at_check
        CHECK ((status = 'RUNNING') = (completed_at IS NULL)),
    -- Only a failure carries an error message.
    CONSTRAINT import_run_error_check
        CHECK (status = 'FAILED' OR error IS NULL)
);

-- Drives "latest COMPLETED run", the default metrics snapshot.
CREATE INDEX import_run_completed_idx ON import_run (completed_at DESC)
    WHERE status = 'COMPLETED';

CREATE TABLE sheet_source_row (
    id              BIGSERIAL PRIMARY KEY,
    -- Mandatory: a source row always belongs to exactly one snapshot.
    import_run_id   TEXT NOT NULL REFERENCES import_run(id),
    spreadsheet_id  TEXT NOT NULL,
    sheet_name      TEXT NOT NULL,
    row_number      INTEGER NOT NULL,
    raw_values      JSONB NOT NULL,
    raw_fingerprint TEXT NOT NULL,
    brand_id        TEXT NOT NULL REFERENCES brand(id),
    owner_id        TEXT NOT NULL REFERENCES person(id),
    fetched_at      TIMESTAMPTZ NOT NULL,
    company_id      TEXT REFERENCES company(id),
    contact_id      TEXT REFERENCES contact(id),
    brand_lead_id   TEXT REFERENCES brand_lead(id),
    validation_errors   JSONB NOT NULL DEFAULT '[]'::jsonb,
    validation_warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
    dedupe_warnings     JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- One row per location per run: re-reading the sheet creates a new run,
    -- never an in-place overwrite of an earlier snapshot.
    CONSTRAINT sheet_source_row_location_unique
        UNIQUE (import_run_id, spreadsheet_id, sheet_name, row_number)
);

CREATE INDEX sheet_source_row_lead_idx  ON sheet_source_row (brand_lead_id);
CREATE INDEX sheet_source_row_sheet_idx ON sheet_source_row (spreadsheet_id, sheet_name);
-- The only access path metrics may use: rows of ONE run.
CREATE INDEX sheet_source_row_run_idx   ON sheet_source_row (import_run_id);

-- --------------------------------------------------------------------------
-- Manual review queue for ambiguous deduplication
-- --------------------------------------------------------------------------
-- Ambiguous company matches are NEVER merged automatically. They land here for
-- a human decision, because an incorrect merge silently destroys two distinct
-- opportunities and is far harder to undo than a duplicate.

CREATE TABLE dedupe_review (
    id            BIGSERIAL PRIMARY KEY,
    brand_id      TEXT NOT NULL REFERENCES brand(id),
    reason        TEXT NOT NULL,
    signal        TEXT NOT NULL,
    left_ref      JSONB NOT NULL,
    right_ref     JSONB NOT NULL,
    resolved_at   TIMESTAMPTZ,
    resolution    TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT dedupe_resolution_check
        CHECK (resolution IS NULL OR resolution IN ('SAME_COMPANY', 'DIFFERENT_COMPANY'))
);

CREATE INDEX dedupe_review_open_idx ON dedupe_review (brand_id) WHERE resolved_at IS NULL;
