begin;

alter table public.kegiatan add column if not exists maps_url text;

create table if not exists public.kegiatan_rsvp (
  id uuid primary key default uuid_generate_v4(),
  kegiatan_id text not null references public.kegiatan(id) on delete cascade,
  pendaftar_id uuid not null references public.pendaftar(id) on delete cascade,
  catatan text,
  created_at timestamptz not null default now(),
  unique (kegiatan_id, pendaftar_id)
);

create index if not exists idx_kegiatan_rsvp_kegiatan on public.kegiatan_rsvp(kegiatan_id, created_at);

alter table public.kegiatan_rsvp enable row level security;
revoke all on public.kegiatan_rsvp from public, anon, authenticated;
grant select, insert, delete on public.kegiatan_rsvp to service_role;

create or replace function public.portal_sync_kegiatan_rsvp_count()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_id text := coalesce(new.kegiatan_id, old.kegiatan_id);
begin
  update public.kegiatan
    set terdaftar_count = (
      select count(*)::integer from public.kegiatan_rsvp where kegiatan_id = target_id
    )
  where id = target_id;
  return null;
end;
$$;

drop trigger if exists portal_sync_kegiatan_rsvp on public.kegiatan_rsvp;
create trigger portal_sync_kegiatan_rsvp
  after insert or delete on public.kegiatan_rsvp
  for each row execute function public.portal_sync_kegiatan_rsvp_count();

revoke all on function public.portal_sync_kegiatan_rsvp_count() from public, anon, authenticated;

commit;
