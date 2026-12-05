-- newsletter_sends was originally scaffolded purely as a send-event log
-- (post_id/subject/started_at/recipient_count/status, no actual content
-- columns). Repurposing it to also hold the draft itself before it's ever
-- sent — one row per newsletter issue, draft or sent — rather than adding a
-- second parallel table, since it was never used (both it and send_log are
-- empty) and the existing columns already fit that shape once content and
-- proper timestamps are added.
alter table newsletter_sends add column if not exists body_json jsonb;
alter table newsletter_sends add column if not exists body_html text;
alter table newsletter_sends add column if not exists created_at timestamptz default now();
alter table newsletter_sends add column if not exists updated_at timestamptz default now();

-- started_at implied "when sending began," which no longer fits now a row
-- exists from the moment it's drafted, not just when sent.
alter table newsletter_sends rename column started_at to sent_at;
alter table newsletter_sends alter column sent_at drop default;
alter table newsletter_sends alter column sent_at drop not null;

alter table newsletter_sends alter column status set default 'draft';
update newsletter_sends set status = 'draft' where status is null;
alter table newsletter_sends alter column status set not null;
alter table newsletter_sends add constraint newsletter_sends_status_check
  check (status in ('draft', 'sending', 'sent', 'failed'));
