-- Separate non-delivery reporting rollup on existing Supabase pg_cron.
-- Two UTC opportunities ensure 9 AM Central across daylight saving transitions.
-- Check once daily for a missing previous-month snapshot; retry the next day
-- if the first-day run was missed. No provider, mail, enrollment or send code.
begin;
select cron.schedule(
 'nstp-reporting-monthly-rollup',
 '0 14,15 * * *',
 $job$
 select public.nstp_rollup_reporting_month(target.month)
 from (select (date_trunc('month',now() at time zone 'America/Chicago')-interval '1 month')::date month) target
 where extract(hour from now() at time zone 'America/Chicago')=9
 and not exists(select 1 from public.nstp_reporting_month_runs where month=target.month);
 $job$
);
commit;
