begin;

create table public.portal_whatsapp_links (
  member_id uuid primary key references public.pendaftar(id) on delete cascade,
  digest text not null unique check (digest ~ '^[0-9a-f]{64}$'),
  whatsapp_normalized text not null check (whatsapp_normalized ~ '^[+]628[0-9]{8,12}$'),
  expires_at timestamptz not null
);
alter table public.portal_whatsapp_links enable row level security;
revoke all on public.portal_whatsapp_links from public, anon, authenticated, service_role;

alter table public.portal_sessions alter column auth_user_id drop not null;
alter table public.portal_sessions add column whatsapp_normalized text;
alter table public.portal_sessions add constraint portal_sessions_identity_check check (
  (auth_user_id is not null and whatsapp_normalized is null)
  or (auth_user_id is null and role = 'member' and whatsapp_normalized is not null
      and whatsapp_normalized ~ '^[+]628[0-9]{8,12}$')
);

create function public.portal_issue_whatsapp_link(p_member_id uuid, p_actor uuid, p_digest text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  phone text;
begin
  if p_actor is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return null; end if;

  select p.whatsapp_normalized into phone
  from public.pendaftar p
  where p.id = p_member_id and p.status = 'disetujui'
    and p.whatsapp ~ '^[+0-9() .-]+$'
  for update;
  if phone is null or phone !~ '^[+]628[0-9]{8,12}$' then return null; end if;

  if not exists (
    select 1 from public.portal_admins a join auth.users u on u.id = a.user_id
    where a.user_id = p_actor and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= clock_timestamp())
  ) then return null; end if;

  insert into public.portal_whatsapp_links (member_id, digest, whatsapp_normalized, expires_at)
  values (p_member_id, p_digest, phone, clock_timestamp() + interval '15 minutes')
  on conflict (member_id) do update set digest = excluded.digest,
    whatsapp_normalized = excluded.whatsapp_normalized, expires_at = excluded.expires_at;

  insert into public.portal_audit_log (actor, action, target)
  values (p_actor::text, 'pendaftar.whatsapp_link.issue', p_member_id::text);
  return phone;
end;
$$;

create function public.portal_redeem_whatsapp_link(
  p_digest text, p_whatsapp text, p_session_id uuid, p_expires_at timestamptz
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  member uuid;
  phone text;
  redeemed_at timestamptz;
begin
  if p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
    or p_whatsapp is null or p_whatsapp !~ '^[+]628[0-9]{8,12}$'
    or p_session_id is null or p_expires_at is null or not isfinite(p_expires_at)
  then return null; end if;

  -- Discover the member without locking the link. All mutations lock member, then link.
  select l.member_id into member from public.portal_whatsapp_links l where l.digest = p_digest;
  if not found then return null; end if;

  select p.whatsapp_normalized into phone from public.pendaftar p
  where p.id = member and p.status = 'disetujui' for update;
  if phone is distinct from p_whatsapp then return null; end if;

  redeemed_at := clock_timestamp();
  if p_expires_at <= redeemed_at then return null; end if;

  -- Recheck the digest under the member lock: another transaction may have replaced or used it.
  delete from public.portal_whatsapp_links l where l.member_id = member
    and l.digest = p_digest and l.whatsapp_normalized = phone and l.expires_at > redeemed_at;
  if not found then return null; end if;

  insert into public.portal_sessions (id, auth_user_id, subject, role, expires_at, whatsapp_normalized)
  values (p_session_id, null, member, 'member', p_expires_at, phone);
  return member;
end;
$$;

create or replace function public.portal_session_is_active(session_id uuid, session_subject uuid, session_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.portal_sessions s
    where s.id = session_id and s.subject = session_subject and s.role = session_role
      and s.expires_at > now()
      and case when s.auth_user_id is null then s.role = 'member' and exists (
        select 1 from public.pendaftar p where p.id = s.subject and p.status = 'disetujui'
          and p.whatsapp_normalized = s.whatsapp_normalized
      ) else exists (
        select 1 from auth.users u where u.id = s.auth_user_id and u.email_confirmed_at is not null
          and (u.banned_until is null or u.banned_until <= now())
          and case s.role when 'admin' then exists (
            select 1 from public.portal_admins a where a.user_id = s.auth_user_id
          ) else exists (
            select 1 from public.pendaftar p where p.id = s.subject and p.status = 'disetujui'
              and lower(btrim(p.email)) = lower(u.email)
          ) end
      ) end
  );
$$;

create or replace function public.portal_revoke_subject_sessions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'portal_admins' then
    delete from public.portal_sessions where subject = old.user_id and role = 'admin';
  elsif tg_op = 'DELETE' then
    -- The member foreign key cascades the link deletion.
    delete from public.portal_sessions where subject = old.id and role = 'member';
  elsif old.status is distinct from new.status then
    delete from public.portal_whatsapp_links where member_id = old.id;
    delete from public.portal_sessions where subject = old.id and role = 'member';
  else
    if old.whatsapp is distinct from new.whatsapp then
      delete from public.portal_whatsapp_links where member_id = old.id;
      delete from public.portal_sessions where subject = old.id and role = 'member' and auth_user_id is null;
    end if;
    if old.email is distinct from new.email then
      delete from public.portal_sessions where subject = old.id and role = 'member' and auth_user_id is not null;
    end if;
  end if;
  return null;
end;
$$;

drop trigger portal_revoke_changed_member on public.pendaftar;
create trigger portal_revoke_changed_member after update of status, email, whatsapp or delete on public.pendaftar
  for each row execute function public.portal_revoke_subject_sessions();

revoke all on function public.portal_issue_whatsapp_link(uuid,uuid,text),
  public.portal_redeem_whatsapp_link(text,text,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.portal_issue_whatsapp_link(uuid,uuid,text),
  public.portal_redeem_whatsapp_link(text,text,uuid,timestamptz) to service_role;

commit;
