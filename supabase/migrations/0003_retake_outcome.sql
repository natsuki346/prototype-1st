-- 「もう一度撮る」 after results is now its own outcome: shown_record_ids keeps what was shown.
-- outcome null still means the attempt was left (app closed, navigated away) without an answer.
alter table public.usage_log drop constraint usage_log_outcome_check;
alter table public.usage_log add constraint usage_log_outcome_check
  check (outcome in ('chosen', 'none_fit', 'no_face', 'no_records', 'error', 'retake'));
