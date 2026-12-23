-- Quantum Access core schema (LLD v1.0, pages 7-9 and 13).
-- All instants are timestamptz (UTC). Campus dates (service_date, effective_date) are Asia/Kolkata calendar dates.
-- Foreign keys are RESTRICT (the default NO ACTION): history is never cascade-deleted.

-- ---------------------------------------------------------------- identity
create table account (
    id                   uuid         primary key,
    login_id             varchar(64)  not null,
    role                 varchar(12)  not null,
    password_hash        text         not null,
    status               varchar(12)  not null,
    must_change_password boolean      not null default true,
    auth_version         int          not null default 0,
    version              bigint       not null default 0,
    created_at           timestamptz  not null,
    updated_at           timestamptz  not null,
    constraint uq_account_login_id unique (login_id),
    constraint uq_account_id_role unique (id, role),
    constraint ck_account_role check (role in ('ADMIN', 'STUDENT', 'STAFF')),
    constraint ck_account_status check (status in ('ACTIVE', 'INACTIVE')),
    constraint ck_account_login_normalized check (login_id = lower(btrim(login_id)) and length(login_id) between 1 and 64),
    constraint ck_account_auth_version check (auth_version >= 0)
);

-- A profile exists only for the matching role: enforced by the composite FK (account_id, role).
create table student_profile (
    account_id  uuid         primary key,
    role        varchar(12)  not null default 'STUDENT',
    student_id  varchar(32)  not null,
    full_name   varchar(150) not null,
    email       varchar(254),
    mobile      varchar(24),
    photo_key   text,
    qr_epoch    int          not null default 0,
    constraint fk_student_profile_account foreign key (account_id, role) references account (id, role),
    constraint ck_student_profile_role check (role = 'STUDENT'),
    constraint uq_student_profile_student_id unique (student_id),
    constraint ck_student_id_format check (student_id = btrim(student_id) and length(student_id) between 1 and 32),
    constraint ck_student_name check (length(btrim(full_name)) between 1 and 150),
    constraint ck_student_qr_epoch check (qr_epoch >= 0)
);

create table staff_profile (
    account_id  uuid         primary key,
    role        varchar(12)  not null default 'STAFF',
    staff_id    varchar(32)  not null,
    full_name   varchar(150) not null,
    email       varchar(254),
    mobile      varchar(24),
    constraint fk_staff_profile_account foreign key (account_id, role) references account (id, role),
    constraint ck_staff_profile_role check (role = 'STAFF'),
    constraint uq_staff_profile_staff_id unique (staff_id),
    constraint ck_staff_id_format check (staff_id = btrim(staff_id) and length(staff_id) between 1 and 32),
    constraint ck_staff_name check (length(btrim(full_name)) between 1 and 150)
);

-- ---------------------------------------------------------------- catalog
create table service (
    id          uuid         primary key,
    code        varchar(32)  not null,
    name        varchar(100) not null,
    active      boolean      not null,
    archived_at timestamptz,
    created_at  timestamptz  not null,
    updated_at  timestamptz  not null,
    version     bigint       not null default 0,
    constraint uq_service_code unique (code),
    constraint ck_service_code check (code ~ '^[A-Z0-9_]{2,32}$'),
    constraint ck_service_name check (length(btrim(name)) between 1 and 100),
    constraint ck_service_archived_inactive check (archived_at is null or active = false)
);

create table student_entitlement (
    id          uuid        primary key,
    student_id  uuid        not null references student_profile (account_id),
    service_id  uuid        not null references service (id),
    enabled     boolean     not null,
    valid_from  timestamptz not null,
    valid_to    timestamptz,
    created_at  timestamptz not null,
    updated_at  timestamptz not null,
    constraint uq_student_entitlement unique (student_id, service_id),
    constraint ck_student_entitlement_validity check (valid_to is null or valid_to > valid_from)
);

create table staff_entitlement (
    id          uuid        primary key,
    staff_id    uuid        not null references staff_profile (account_id),
    service_id  uuid        not null references service (id),
    enabled     boolean     not null,
    valid_from  timestamptz not null,
    valid_to    timestamptz,
    created_at  timestamptz not null,
    updated_at  timestamptz not null,
    constraint uq_staff_entitlement unique (staff_id, service_id),
    constraint ck_staff_entitlement_validity check (valid_to is null or valid_to > valid_from)
);

-- ---------------------------------------------------------------- schedule
create table policy_revision (
    id             uuid        primary key,
    service_id     uuid        not null references service (id),
    revision_no    int         not null,
    effective_date date        not null,
    mode           varchar(12) not null,
    daily_limit    int,
    status         varchar(12) not null,
    created_by     uuid        not null references account (id),
    created_at     timestamptz not null,
    published_at   timestamptz,
    version        bigint      not null default 0,
    constraint uq_policy_revision_no unique (service_id, revision_no),
    constraint ck_policy_mode check (mode in ('SESSION', 'DAILY', 'UNLIMITED')),
    constraint ck_policy_status check (status in ('DRAFT', 'PUBLISHED')),
    constraint ck_policy_daily_limit check (
        (mode = 'DAILY' and daily_limit is not null and daily_limit > 0)
        or (mode <> 'DAILY' and daily_limit is null)),
    constraint ck_policy_published_at check ((status = 'PUBLISHED') = (published_at is not null))
);
-- Unique published effective date per service.
create unique index uq_policy_published_effective
    on policy_revision (service_id, effective_date) where status = 'PUBLISHED';

create table session_rule (
    id            uuid        primary key,
    revision_id   uuid        not null references policy_revision (id),
    name          varchar(80) not null,
    weekday       smallint    not null,
    start_local   time        not null,
    end_local     time        not null,
    end_next_day  boolean     not null,
    session_limit int,
    constraint uq_session_rule_name unique (revision_id, weekday, name),
    constraint ck_session_rule_weekday check (weekday between 1 and 7),
    constraint ck_session_rule_name check (length(btrim(name)) between 1 and 80),
    -- duration > 0 and <= 24h: same-day rules must end after they start; overnight rules
    -- end at or before their start time on the next day (equal = exactly 24 hours).
    constraint ck_session_rule_duration check (
        (end_next_day = false and end_local > start_local)
        or (end_next_day = true and end_local <= start_local)),
    constraint ck_session_rule_limit check (session_limit is null or session_limit > 0)
);

create table service_day (
    id           uuid        primary key,
    service_id   uuid        not null references service (id),
    service_date date        not null,
    revision_id  uuid        not null references policy_revision (id),
    created_at   timestamptz not null,
    constraint uq_service_day unique (service_id, service_date)
);

create table session_instance (
    id             uuid        primary key,
    service_day_id uuid        not null references service_day (id),
    rule_id        uuid        not null references session_rule (id),
    name_snapshot  varchar(80) not null,
    starts_at      timestamptz not null,
    ends_at        timestamptz not null,
    constraint uq_session_instance unique (service_day_id, rule_id),
    constraint ck_session_instance_interval check (ends_at > starts_at)
);
create index ix_session_instance_interval on session_instance (starts_at, ends_at);

create table quota_window (
    id                  uuid        primary key,
    service_day_id      uuid        not null references service_day (id),
    session_instance_id uuid        references session_instance (id),
    mode                varchar(12) not null,
    max_scans           int,
    constraint ck_quota_window_mode check (mode in ('SESSION', 'DAILY', 'UNLIMITED')),
    constraint ck_quota_window_max check (max_scans is null or max_scans > 0),
    constraint ck_quota_window_shape check (
        (mode = 'DAILY' and session_instance_id is null and max_scans is not null)
        or (mode = 'SESSION' and session_instance_id is not null and max_scans is not null)
        or (mode = 'UNLIMITED' and session_instance_id is not null and max_scans is null))
);
create unique index uq_quota_window_daily on quota_window (service_day_id) where session_instance_id is null;
create unique index uq_quota_window_session on quota_window (session_instance_id) where session_instance_id is not null;

create table quota_counter (
    student_id      uuid        not null references student_profile (account_id),
    window_id       uuid        not null references quota_window (id),
    used_count      int         not null default 0,
    last_granted_at timestamptz,
    constraint pk_quota_counter primary key (student_id, window_id),
    constraint ck_quota_counter_used check (used_count >= 0)
);

-- ---------------------------------------------------------------- credentials
create table qr_token (
    token_hash bytea       primary key,
    student_id uuid        not null references student_profile (account_id),
    epoch      int         not null,
    issued_at  timestamptz not null,
    expires_at timestamptz not null,
    constraint ck_qr_token_hash_len check (octet_length(token_hash) = 32),
    constraint ck_qr_token_expiry check (expires_at > issued_at)
);
create index ix_qr_token_expires on qr_token (expires_at);
create index ix_qr_token_student on qr_token (student_id);

create table refresh_session (
    id          uuid        primary key,
    account_id  uuid        not null references account (id),
    token_hash  bytea       not null,
    family_id   uuid        not null,
    created_at  timestamptz not null,
    expires_at  timestamptz not null,
    revoked_at  timestamptz,
    replaced_by uuid        references refresh_session (id),
    constraint uq_refresh_session_hash unique (token_hash),
    constraint ck_refresh_hash_len check (octet_length(token_hash) = 32),
    constraint ck_refresh_expiry check (expires_at > created_at)
);
create index ix_refresh_session_account on refresh_session (account_id, expires_at);
create index ix_refresh_session_family on refresh_session (family_id);

-- ---------------------------------------------------------------- scans
create table scan_request (
    staff_id    uuid        not null references staff_profile (account_id),
    request_id  uuid        not null,
    fingerprint bytea       not null,
    created_at  timestamptz not null,
    constraint pk_scan_request primary key (staff_id, request_id)
);

create table scan_attempt (
    id                  uuid        primary key,
    staff_id            uuid        not null references staff_profile (account_id),
    request_id          uuid        not null,
    request_fingerprint bytea       not null,
    service_id          uuid        not null references service (id),
    student_id          uuid        references student_profile (account_id),
    session_instance_id uuid        references session_instance (id),
    window_id           uuid        references quota_window (id),
    decision            varchar(8)  not null,
    reason_code         varchar(40) not null,
    scanned_at          timestamptz not null,
    used_after          int,
    max_scans           int,
    result_snapshot     jsonb       not null,
    constraint uq_scan_attempt_request unique (staff_id, request_id),
    constraint fk_scan_attempt_request foreign key (staff_id, request_id) references scan_request (staff_id, request_id),
    constraint ck_scan_attempt_decision check (decision in ('GRANTED', 'DENIED')),
    constraint ck_scan_attempt_granted check (decision <> 'GRANTED'
        or (reason_code = 'OK' and student_id is not null and window_id is not null and used_after is not null))
);
create index ix_scan_attempt_service on scan_attempt (service_id, scanned_at desc);
create index ix_scan_attempt_student on scan_attempt (student_id, scanned_at desc);
create index ix_scan_attempt_staff on scan_attempt (staff_id, scanned_at desc);
create index ix_scan_attempt_time on scan_attempt (scanned_at desc, id desc);

-- ---------------------------------------------------------------- audit and import
create table audit_event (
    id             uuid        primary key,
    actor_id       uuid        not null references account (id),
    action         varchar(48) not null,
    entity_type    varchar(40) not null,
    entity_id      uuid,
    at             timestamptz not null,
    safe_diff      jsonb,
    correlation_id uuid        not null
);
create index ix_audit_event_at on audit_event (at desc, id desc);
create index ix_audit_event_actor on audit_event (actor_id, at desc);

create table import_job (
    id           uuid        primary key,
    actor_id     uuid        not null references account (id),
    state        varchar(20) not null,
    file_hash    bytea       not null,
    file_name    varchar(255),
    created_at   timestamptz not null,
    completed_at timestamptz,
    counts       jsonb,
    row_errors   jsonb,
    plan         jsonb,
    constraint ck_import_job_state check (state in ('PREVIEWED', 'COMMITTED', 'FAILED', 'CREDENTIALS_ISSUED'))
);

-- ---------------------------------------------------------------- immutability guards
create function qa_reject_mutation() returns trigger language plpgsql as $$
begin
    raise exception '% on % is not permitted (append-only)', tg_op, tg_table_name using errcode = '42501';
end $$;

create trigger trg_audit_event_append_only before update or delete on audit_event
    for each row execute function qa_reject_mutation();
create trigger trg_scan_attempt_append_only before update or delete on scan_attempt
    for each row execute function qa_reject_mutation();

-- Published policy revisions and their rules are immutable.
create function qa_guard_published_revision() returns trigger language plpgsql as $$
begin
    if tg_op = 'DELETE' then
        if old.status = 'PUBLISHED' then
            raise exception 'published policy revision % is immutable', old.id using errcode = '42501';
        end if;
        return old;
    end if;
    if old.status = 'PUBLISHED' then
        raise exception 'published policy revision % is immutable', old.id using errcode = '42501';
    end if;
    return new;
end $$;
create trigger trg_policy_revision_immutable before update or delete on policy_revision
    for each row execute function qa_guard_published_revision();

create function qa_guard_published_rule() returns trigger language plpgsql as $$
declare
    rev_id uuid;
begin
    rev_id := case when tg_op = 'DELETE' then old.revision_id else new.revision_id end;
    if exists (select 1 from policy_revision where id = rev_id and status = 'PUBLISHED')
       or (tg_op <> 'INSERT' and exists (select 1 from policy_revision where id = old.revision_id and status = 'PUBLISHED')) then
        raise exception 'rules of a published revision are immutable' using errcode = '42501';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger trg_session_rule_immutable before insert or update or delete on session_rule
    for each row execute function qa_guard_published_rule();

-- Generated service days for today or earlier (campus date) are immutable; future days may be rebuilt.
create function qa_guard_service_day() returns trigger language plpgsql as $$
begin
    if old.service_date <= (now() at time zone 'Asia/Kolkata')::date then
        raise exception 'service day % (%) is active or past and immutable', old.id, old.service_date using errcode = '42501';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger trg_service_day_immutable before update or delete on service_day
    for each row execute function qa_guard_service_day();

create function qa_guard_session_instance() returns trigger language plpgsql as $$
begin
    if tg_op = 'UPDATE' then
        raise exception 'session instances are immutable' using errcode = '42501';
    end if;
    if old.starts_at <= now() then
        raise exception 'started session instance % is immutable', old.id using errcode = '42501';
    end if;
    return old;
end $$;
create trigger trg_session_instance_immutable before update or delete on session_instance
    for each row execute function qa_guard_session_instance();
