do $$begin if current_database()<>'nstp_reporting_fixture' then raise exception 'Local fixture required';end if;end$$;
insert into public.nstp_reporting_attribution(delivery_id,action)
select id,'advertising_engaged' from public.nstp_reporting_deliveries;
insert into public.nstp_reporting_attribution(delivery_id,action)
select id,'advertising_engaged' from public.nstp_reporting_deliveries on conflict do nothing;
do $$begin
 if (select count(*) from public.nstp_reporting_attribution)<>1 then raise exception 'Duplicate attribution';end if;
 if has_table_privilege('anon','public.nstp_reporting_attribution','SELECT') or has_table_privilege('authenticated','public.nstp_reporting_attribution','INSERT') then raise exception 'Attribution exposure';end if;
end$$;
select 'PASS attribution uniqueness and privacy' as result;
