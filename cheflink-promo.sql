create table public.cheflink_promo_daily (
 day date not null,
 audience text not null check (audience in ('chef','restaurant')),
 placement text not null check (placement in ('homepage','signup','chatbot','direct')),
 event text not null check (event in ('promo_click','landing_view','example_open','builder_open','account_confirmed')),
 total integer not null default 0 check (total between 0 and 100000),
 primary key (day,audience,placement,event)
);
create table public.cheflink_promo_conversions (
 fingerprint text primary key check (fingerprint ~ '^[a-f0-9]{64}$'),
 day date not null
);
alter table public.cheflink_promo_daily enable row level security;
alter table public.cheflink_promo_conversions enable row level security;
revoke all on public.cheflink_promo_daily,public.cheflink_promo_conversions from anon,authenticated;
grant select on public.cheflink_promo_daily to authenticated;
grant all on public.cheflink_promo_daily,public.cheflink_promo_conversions to service_role;
create policy cheflink_admin_promo_read on public.cheflink_promo_daily for select to authenticated
 using ((select auth.jwt()->>'email')=any(array['marc@webescapade.com','marcteleki@me.com','mteleki@gmail.com','marcteleki@icloud.com']));
create function public.cheflink_promo_record(p_audience text,p_placement text,p_event text,p_conversion text default null)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d date := (now() at time zone 'Australia/Sydney')::date; n integer;
begin
 if p_audience not in ('chef','restaurant') or p_placement not in ('homepage','signup','chatbot','direct') or p_event not in ('promo_click','landing_view','example_open','builder_open','account_confirmed') then raise exception 'Invalid campaign event'; end if;
 if p_event='account_confirmed' then
   if p_conversion is null or p_conversion !~ '^[a-f0-9]{64}$' then raise exception 'Invalid conversion'; end if;
   insert into public.cheflink_promo_conversions(fingerprint,day) values(p_conversion,d) on conflict do nothing;
   get diagnostics n = row_count;
   if n=0 then return false; end if;
 end if;
 insert into public.cheflink_promo_daily(day,audience,placement,event,total) values(d,p_audience,p_placement,p_event,1)
 on conflict(day,audience,placement,event) do update set total=least(public.cheflink_promo_daily.total+1,100000);
 return true;
end;
$$;
revoke all on function public.cheflink_promo_record(text,text,text,text) from public,anon,authenticated;
grant execute on function public.cheflink_promo_record(text,text,text,text) to service_role;
