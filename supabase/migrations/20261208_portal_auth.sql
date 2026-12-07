begin;

create table if not exists public.portal_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.portal_sessions (
  id uuid primary key,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  subject uuid not null,
  role text not null check (role in ('member', 'admin')),
  expires_at timestamptz not null,
  check (role <> 'admin' or subject = auth_user_id)
);
create index if not exists portal_sessions_subject_role_idx on public.portal_sessions(subject, role);
create index if not exists portal_sessions_expiry_idx on public.portal_sessions(expires_at);

create table if not exists public.portal_login_limits (
  scope text primary key,
  window_start timestamptz not null,
  hits integer not null
);

alter table public.portal_admins enable row level security;
alter table public.portal_sessions enable row level security;
alter table public.portal_login_limits enable row level security;
revoke all on public.portal_admins, public.portal_sessions, public.portal_login_limits from anon, authenticated;
grant select on public.portal_admins to service_role;
grant select, insert, delete on public.portal_sessions to service_role;

-- Public registration and directory access go through the application, not PostgREST.
drop policy if exists "Publik dapat mendaftarkan profil alumni" on public.pendaftar;
drop policy if exists "Publik melihat alumni terverifikasi di direktori" on public.pendaftar;
revoke all on public.pendaftar from anon, authenticated;
grant select, insert, update, delete on public.pendaftar to service_role;

create or replace function public.portal_admin_has_email(address text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.portal_admins a join auth.users u on u.id = a.user_id
    where lower(u.email) = address
  );
$$;

create or replace function public.portal_session_is_active(session_id uuid, session_subject uuid, session_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.portal_sessions s join auth.users u on u.id = s.auth_user_id
    where s.id = session_id and s.subject = session_subject and s.role = session_role
      and s.expires_at > now() and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
      and case s.role when 'admin' then exists (
        select 1 from public.portal_admins a where a.user_id = s.auth_user_id
      ) else exists (
        select 1 from public.pendaftar p where p.id = s.subject and p.status = 'disetujui'
          and lower(btrim(p.email)) = lower(u.email)
      ) end
  );
$$;

create or replace function public.portal_take_login_attempt(account_scope text, role_scope text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  account_hits integer;
  role_hits integer;
  active_window timestamptz := date_bin(interval '15 minutes', now(), timestamptz '2000-01-01 UTC');
begin
  delete from public.portal_login_limits where window_start < active_window - interval '15 minutes';
  insert into public.portal_login_limits as limits values (role_scope, active_window, 1)
  on conflict (scope) do update set window_start = excluded.window_start,
    hits = case when limits.window_start = excluded.window_start then least(limits.hits + 1, 121) else 1 end
  returning hits into role_hits;
  if role_hits > 120 then return false; end if;
  insert into public.portal_login_limits as limits values (account_scope, active_window, 1)
  on conflict (scope) do update set window_start = excluded.window_start,
    hits = case when limits.window_start = excluded.window_start then least(limits.hits + 1, 6) else 1 end
  returning hits into account_hits;
  return account_hits <= 5;
end;
$$;

create or replace function public.portal_revoke_subject_sessions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'portal_admins' then
    delete from public.portal_sessions where subject = old.user_id and role = 'admin';
  elsif tg_op = 'DELETE' then
    delete from public.portal_sessions where subject = old.id and role = 'member';
  elsif old.status is distinct from new.status or old.email is distinct from new.email then
    delete from public.portal_sessions where subject = old.id and role = 'member';
  end if;
  return null;
end;
$$;

drop trigger if exists portal_revoke_removed_admin on public.portal_admins;
create trigger portal_revoke_removed_admin after delete on public.portal_admins
  for each row execute function public.portal_revoke_subject_sessions();
drop trigger if exists portal_revoke_changed_member on public.pendaftar;
create trigger portal_revoke_changed_member after update of status, email or delete on public.pendaftar
  for each row execute function public.portal_revoke_subject_sessions();

revoke all on function public.portal_admin_has_email(text), public.portal_session_is_active(uuid,uuid,text), public.portal_take_login_attempt(text,text), public.portal_revoke_subject_sessions() from public, anon, authenticated;
grant execute on function public.portal_admin_has_email(text), public.portal_session_is_active(uuid,uuid,text), public.portal_take_login_attempt(text,text) to service_role;

commit;
