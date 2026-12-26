-- Aggregate rate counters only. Conversations and raw IP addresses are not stored.
create table public.cheflink_chat_usage (
  day date not null,
  fingerprint text not null,
  requests integer not null default 0,
  hour_bucket timestamptz not null,
  hour_count integer not null default 0,
  minute_bucket timestamptz not null,
  minute_count integer not null default 0,
  primary key(day,fingerprint)
);
alter table public.cheflink_chat_usage enable row level security;
revoke all on public.cheflink_chat_usage from anon,authenticated;
grant select on public.cheflink_chat_usage to authenticated;
grant all on public.cheflink_chat_usage to service_role;
create policy cheflink_admin_chat_usage on public.cheflink_chat_usage for select to authenticated
using ((select auth.jwt()->>'email') = any(array['marc@webescapade.com','marcteleki@me.com','mteleki@gmail.com','marcteleki@icloud.com']));

create function public.cheflink_chat_reserve(p_fingerprint text,p_limit integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'Australia/Sydney')::date;
  h timestamptz:=date_trunc('hour',now()); m timestamptz:=date_trunc('minute',now());
  r public.cheflink_chat_usage; total integer;
begin
  if p_fingerprint !~ '^[a-f0-9]{64}$' then raise exception 'Invalid counter'; end if;
  perform pg_catalog.pg_advisory_xact_lock(527102613);
  delete from public.cheflink_chat_usage where day<d-3;
  select coalesce(sum(requests),0) into total from public.cheflink_chat_usage where day=d;
  if total>=greatest(0,least(500,p_limit)) then return jsonb_build_object('allowed',false,'reason','daily'); end if;
  select * into r from public.cheflink_chat_usage where day=d and fingerprint=p_fingerprint;
  if found and ((r.hour_bucket=h and r.hour_count>=12) or (r.minute_bucket=m and r.minute_count>=4)) then
    return jsonb_build_object('allowed',false,'reason','visitor');
  end if;
  insert into public.cheflink_chat_usage(day,fingerprint,requests,hour_bucket,hour_count,minute_bucket,minute_count)
    values(d,p_fingerprint,1,h,1,m,1)
    on conflict(day,fingerprint) do update set requests=cheflink_chat_usage.requests+1,
      hour_count=case when cheflink_chat_usage.hour_bucket=h then cheflink_chat_usage.hour_count+1 else 1 end,
      minute_count=case when cheflink_chat_usage.minute_bucket=m then cheflink_chat_usage.minute_count+1 else 1 end,
      hour_bucket=h,minute_bucket=m;
  return jsonb_build_object('allowed',true,'used',total+1);
end $$;
revoke all on function public.cheflink_chat_reserve(text,integer) from public,anon,authenticated;
grant execute on function public.cheflink_chat_reserve(text,integer) to service_role;
