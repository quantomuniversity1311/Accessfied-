-- One permanent QR code per student (product decision 2026-12-23, replaces the 45-second codes of LLD p.11).
-- A null expires_at means the code never expires; it ends only when an administrator resets it (qr_epoch).
alter table qr_token alter column expires_at drop not null;
