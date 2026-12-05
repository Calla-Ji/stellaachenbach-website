-- send_log's FK to newsletter_sends had no ON DELETE behavior specified
-- (defaults to NO ACTION), so deleting a sent newsletter was blocked by its
-- own per-recipient tracking rows — send_log entries are meaningless
-- without their parent issue, so cascading the delete is correct here.
alter table send_log drop constraint send_log_send_id_fkey;
alter table send_log add constraint send_log_send_id_fkey
  foreign key (send_id) references newsletter_sends(id) on delete cascade;
