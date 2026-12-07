-- Run after supabase/schema.sql and before 20261208_portal_auth.sql.
-- Fails on legacy duplicate canonical email/WhatsApp rows; resolve them manually first.
begin;

create or replace function public.portal_normalize_whatsapp(raw text)
returns text language sql immutable set search_path = '' as $$
  select case
    when digits ~ '^62' then '+' || digits
    when digits ~ '^0' then '+62' || substr(digits, 2)
    when digits ~ '^8' then '+62' || digits
  end
  from (select regexp_replace(coalesce(raw, ''), '\D', '', 'g') as digits) d;
$$;

alter table public.pendaftar
  add column if not exists invite_status text not null default 'not_sent'
    check (invite_status in ('not_sent', 'sent', 'failed')),
  add column if not exists invite_token uuid,
  add column if not exists invite_claimed_at timestamptz,
  add column if not exists email_normalized text generated always as (nullif(lower(btrim(email)), '')) stored,
  add column if not exists whatsapp_normalized text generated always as (public.portal_normalize_whatsapp(whatsapp)) stored;

alter table public.pendaftar drop constraint if exists pendaftar_whatsapp_key;
create unique index if not exists pendaftar_email_normalized_key on public.pendaftar(email_normalized) where email_normalized is not null;
create unique index if not exists pendaftar_whatsapp_normalized_key on public.pendaftar(whatsapp_normalized);
create index if not exists pendaftar_directory_idx on public.pendaftar(status, tampil_di_direktori);

create table if not exists public.portal_audit_log (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  target text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.portal_audit_log enable row level security;
revoke all on public.portal_audit_log from anon, authenticated;
grant select, insert on public.portal_audit_log to service_role;

create or replace function public.portal_pendaftar_json(p public.pendaftar)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'nama_lengkap', p.nama_lengkap, 'angkatan', p.angkatan, 'prodi', p.prodi,
    'wilayah', p.wilayah, 'pekerjaan', p.pekerjaan, 'perusahaan', p.perusahaan, 'foto_url', p.foto_url,
    'siap_mentoring', p.siap_mentoring, 'whatsapp', p.whatsapp, 'email', p.email,
    'tampil_di_direktori', p.tampil_di_direktori, 'status', p.status,
    'invite_status', p.invite_status, 'created_at', p.created_at
  );
$$;

create or replace function public.portal_create_pendaftar(p_input jsonb, p_status text, p_actor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  created public.pendaftar;
begin
  if p_status not in ('menunggu', 'disetujui', 'ditolak') then raise exception 'invalid status'; end if;
  if p_status <> 'menunggu' and p_actor is null then raise exception 'actor required'; end if;
  insert into public.pendaftar (nama_lengkap, angkatan, prodi, wilayah, whatsapp, email, pekerjaan,
    perusahaan, foto_url, siap_mentoring, tampil_di_direktori, status)
  values (p_input->>'nama_lengkap', (p_input->>'angkatan')::int, p_input->>'prodi', p_input->>'wilayah',
    p_input->>'whatsapp', p_input->>'email', p_input->>'pekerjaan', p_input->>'perusahaan',
    p_input->>'foto_url', coalesce((p_input->>'siap_mentoring')::boolean, false),
    coalesce((p_input->>'tampil_di_direktori')::boolean, false), p_status)
  returning * into created;
  if p_actor is not null then
    insert into public.portal_audit_log(actor, action, target, detail)
    values (p_actor, 'pendaftar.create', created.id::text, jsonb_build_object('status', p_status));
  end if;
  return public.portal_pendaftar_json(created);
end;
$$;

create or replace function public.portal_change_pendaftar(
  p_id uuid, p_actor text, p_action text, p_value text, p_token uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_row public.pendaftar;
  updated public.pendaftar;
begin
  select * into current_row from public.pendaftar where id = p_id for update;
  if not found then return jsonb_build_object('outcome', 'not_found'); end if;

  if p_action = 'status' then
    if p_value not in ('menunggu', 'disetujui', 'ditolak') then raise exception 'invalid status'; end if;
    update public.pendaftar set status = p_value,
      invite_status = case when p_value = 'disetujui' then invite_status else 'not_sent' end,
      invite_token = null, invite_claimed_at = null
      where id = p_id returning * into updated;
    insert into public.portal_audit_log(actor, action, target, detail)
    values (p_actor, 'pendaftar.status', p_id::text, jsonb_build_object('from', current_row.status, 'to', p_value));
    return jsonb_build_object('outcome', 'ok', 'changed', current_row.status is distinct from p_value,
      'row', public.portal_pendaftar_json(updated));
  elsif p_action = 'email' then
    update public.pendaftar set email = nullif(lower(btrim(p_value)), ''), invite_status = 'not_sent',
      invite_token = null, invite_claimed_at = null
      where id = p_id returning * into updated;
    insert into public.portal_audit_log(actor, action, target) values (p_actor, 'pendaftar.email', p_id::text);
    return jsonb_build_object('outcome', 'ok', 'changed', current_row.email is distinct from updated.email,
      'row', public.portal_pendaftar_json(updated));
  elsif p_action = 'invite_claim' then
    if current_row.status <> 'disetujui' or current_row.email_normalized is null then
      return jsonb_build_object('outcome', 'ineligible');
    end if;
    if current_row.invite_token is not null and current_row.invite_claimed_at > now() - interval '2 minutes' then
      return jsonb_build_object('outcome', 'busy');
    end if;
    update public.pendaftar set invite_token = p_token, invite_claimed_at = now()
      where id = p_id returning * into updated;
    return jsonb_build_object('outcome', 'ok', 'row', public.portal_pendaftar_json(updated));
  elsif p_action = 'invite_result' then
    if p_value not in ('sent', 'failed') then raise exception 'invalid invite status'; end if;
    if current_row.invite_token is distinct from p_token then return jsonb_build_object('outcome', 'superseded'); end if;
    update public.pendaftar set invite_status = p_value, invite_token = null, invite_claimed_at = null
      where id = p_id returning * into updated;
    insert into public.portal_audit_log(actor, action, target, detail)
    values (p_actor, 'pendaftar.invite', p_id::text, jsonb_build_object('result', p_value));
    return jsonb_build_object('outcome', 'ok', 'row', public.portal_pendaftar_json(updated));
  elsif p_action = 'delete' then
    delete from public.pendaftar where id = p_id;
    insert into public.portal_audit_log(actor, action, target) values (p_actor, 'pendaftar.delete', p_id::text);
    return jsonb_build_object('outcome', 'ok');
  end if;
  raise exception 'unknown action';
end;
$$;

-- CMS: one versioned document per section; agendas live in public.kegiatan.
create table if not exists public.portal_cms_documents (
  key text primary key check (key in ('pengurus', 'settings', 'landing', 'lokers', 'beritas')),
  value jsonb not null,
  version integer not null default 1,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.portal_cms_documents enable row level security;
revoke all on public.portal_cms_documents from anon, authenticated;
grant select, insert, update on public.portal_cms_documents to service_role;

alter table public.kegiatan add column if not exists penanggung_jawab text;
alter table public.kegiatan add column if not exists updated_by text;
alter table public.kegiatan drop constraint if exists kegiatan_slug_key;
drop policy if exists "Publik dapat melihat kegiatan" on public.kegiatan;
revoke all on public.kegiatan from anon, authenticated;
grant select, insert, update, delete on public.kegiatan to service_role;

create or replace function public.portal_audit_content()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  -- Fields are read from jsonb because kegiatan has `id` and portal_cms_documents has `key`.
  -- Deletes carry no row author; the app sets portal.actor through portal_delete_kegiatan.
  -- Deletes made directly in the database are logged as 'database', never as the last editor.
  insert into public.portal_audit_log(actor, action, target)
  values (
    case when tg_op = 'DELETE' then coalesce(nullif(current_setting('portal.actor', true), ''), 'database')
      else coalesce(changed->>'updated_by', 'unknown') end,
    tg_table_name || '.' || lower(tg_op),
    coalesce(changed->>'id', changed->>'key')
  );
  return null;
end;
$$;
drop trigger if exists portal_audit_cms on public.portal_cms_documents;
create trigger portal_audit_cms after insert or update on public.portal_cms_documents
  for each row execute function public.portal_audit_content();
drop trigger if exists portal_audit_kegiatan on public.kegiatan;
create trigger portal_audit_kegiatan after insert or update or delete on public.kegiatan
  for each row execute function public.portal_audit_content();

-- Records the acting admin for the delete audit entry (transaction-local setting).
create or replace function public.portal_delete_kegiatan(p_id text, p_actor text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('portal.actor', p_actor, true);
  delete from public.kegiatan where id = p_id;
  return found;
end;
$$;

revoke all on function public.portal_normalize_whatsapp(text), public.portal_pendaftar_json(public.pendaftar),
  public.portal_create_pendaftar(jsonb,text,text), public.portal_change_pendaftar(uuid,text,text,text,uuid),
  public.portal_audit_content(), public.portal_delete_kegiatan(text,text) from public, anon, authenticated;
grant execute on function public.portal_normalize_whatsapp(text), public.portal_create_pendaftar(jsonb,text,text),
  public.portal_change_pendaftar(uuid,text,text,text,uuid), public.portal_delete_kegiatan(text,text) to service_role;

commit;
