-- Every staff attempt is logged when it starts; the outcome is filled in when it ends.
-- outcome null = the attempt was left (retake, navigated away) without an answer.
alter table public.usage_log
  add column outcome text check (outcome in ('chosen', 'none_fit', 'no_face', 'no_records', 'error'));
