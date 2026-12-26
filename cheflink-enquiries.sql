-- ChefLink enquiries are private; the public website submits through the Edge Function.
create table public.cheflink_enquiries (
  id uuid primary key,
  chef_id bigint references public."Chefs"(id) on delete set null,
  chef_name text not null,
  recipient text not null,
  sender_email text not null,
  fingerprint text not null,
  payload jsonb not null,
  state text not null default 'sending' check (state in ('sending','accepted','failed')),
  attempts integer not null default 1,
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cheflink_enquiries_created on public.cheflink_enquiries (created_at desc);
create index cheflink_enquiries_fingerprint on public.cheflink_enquiries (fingerprint, created_at desc);
create index cheflink_enquiries_sender on public.cheflink_enquiries (sender_email, created_at desc);
alter table public.cheflink_enquiries enable row level security;
revoke all on public.cheflink_enquiries from anon, authenticated;
grant select on public.cheflink_enquiries to authenticated;
grant all on public.cheflink_enquiries to service_role;
create policy cheflink_admin_read_enquiries on public.cheflink_enquiries for select to authenticated
using ((auth.jwt()->>'email') = any(array['marc@webescapade.com','marcteleki@me.com','mteleki@gmail.com','marcteleki@icloud.com']));

-- Serialize only the reservation, never a network request. Retries keep the same email content.
create function public.cheflink_reserve_enquiry(p_id uuid, p_chef bigint, p_payload jsonb, p_fingerprint text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.cheflink_enquiries; c public."Chefs";
begin
  perform pg_catalog.pg_advisory_xact_lock(527102612);
  select * into r from public.cheflink_enquiries where id=p_id;
  if found then
    if r.chef_id is distinct from p_chef or r.payload is distinct from p_payload or r.fingerprint <> p_fingerprint then
      return jsonb_build_object('action','conflict');
    end if;
    if r.state='accepted' then return jsonb_build_object('action','accepted'); end if;
    if r.created_at < now()-interval '23 hours' or r.attempts >= 3 then
      return jsonb_build_object('action','expired');
    end if;
    if r.state='sending' and r.updated_at > now()-interval '60 seconds' then
      return jsonb_build_object('action','processing');
    end if;
    -- Approval is checked again before every retry.
    if not exists(select 1 from public."Chefs" where id=p_chef and approved=true) then
      return jsonb_build_object('action','unavailable');
    end if;
    update public.cheflink_enquiries set state='sending', attempts=attempts+1,updated_at=now() where id=p_id returning * into r;
    return jsonb_build_object('action','send','row',to_jsonb(r));
  end if;
  select * into c from public."Chefs" where id=p_chef and approved=true;
  if not found or c.email is null or c.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return jsonb_build_object('action','unavailable');
  end if;
  if (select count(*) from public.cheflink_enquiries where fingerprint=p_fingerprint and created_at>now()-interval '1 hour') >= 5
    or (select count(*) from public.cheflink_enquiries where sender_email=p_payload->>'email' and created_at>now()-interval '1 hour') >= 5
    or (select count(*) from public.cheflink_enquiries where created_at>now()-interval '1 day') >= 100 then
    return jsonb_build_object('action','limited');
  end if;
  insert into public.cheflink_enquiries(id,chef_id,chef_name,recipient,sender_email,fingerprint,payload)
    values(p_id,p_chef,c.name,trim(c.email),p_payload->>'email',p_fingerprint,p_payload) returning * into r;
  return jsonb_build_object('action','send','row',to_jsonb(r));
end $$;
revoke all on function public.cheflink_reserve_enquiry(uuid,bigint,jsonb,text) from public, anon, authenticated;
grant execute on function public.cheflink_reserve_enquiry(uuid,bigint,jsonb,text) to service_role;
