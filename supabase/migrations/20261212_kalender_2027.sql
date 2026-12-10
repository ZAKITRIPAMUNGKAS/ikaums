begin;

create table if not exists public.kalender_settings (
  id text primary key,
  judul text not null,
  deskripsi text,
  harga_satuan integer not null default 50000,
  info_ongkir text,
  bank_nama text,
  bank_rekening text,
  bank_atas_nama text,
  batas_pesan text,
  aktif boolean not null default true,
  updated_by text,
  updated_at timestamptz not null default now()
);

insert into public.kalender_settings (
  id, judul, deskripsi, harga_satuan, info_ongkir,
  bank_nama, bank_rekening, bank_atas_nama, batas_pesan, aktif
)
values (
  'default',
  'Kalender Dinding IKA UMS Jakarta Raya 2027',
  'Kalender resmi Keluarga Alumni Universitas Muhammadiyah Surakarta Wilayah Jakarta Raya. Setiap pemesanan sekaligus memperbarui pendataan alamat alumni untuk pengiriman ke rumah atau kantor.',
  50000,
  'Termasuk ongkos kirim Jabodetabek (pengiriman bertahap ke alamat rumah/kantor)',
  'Dalam penetapan bendahara',
  '-',
  'IKA UMS Wilayah Jabodetabek',
  'Menunggu konfirmasi gelombang cetak',
  true
)
on conflict (id) do nothing;

create table if not exists public.kalender_orders (
  id uuid primary key default uuid_generate_v4(),
  pendaftar_id uuid references public.pendaftar(id) on delete set null,
  nama_lengkap text not null,
  angkatan integer not null,
  prodi text not null,
  wilayah text not null,
  whatsapp text not null,
  jumlah integer not null check (jumlah >= 1 and jumlah <= 100),
  tipe_alamat text not null check (tipe_alamat in ('Rumah', 'Kantor')),
  alamat_lengkap text not null,
  catatan text,
  total_nominal integer not null default 0,
  bukti_url text,
  status text not null default 'menunggu_bayar' check (status in ('menunggu_bayar', 'lunas', 'diproses', 'dikirim', 'dibatalkan')),
  created_at timestamptz not null default now()
);

create index if not exists idx_kalender_orders_created on public.kalender_orders(created_at desc);

create table if not exists public.kalender_sponsors (
  id uuid primary key default uuid_generate_v4(),
  nama_sponsor text not null,
  nama_pic text not null,
  angkatan integer,
  whatsapp text not null,
  posisi_slot text not null default 'Halaman Depan / Belakang',
  nominal_dukungan integer,
  logo_url text,
  catatan text,
  status text not null default 'menunggu' check (status in ('menunggu', 'disetujui', 'dibatalkan')),
  created_at timestamptz not null default now()
);

create index if not exists idx_kalender_sponsors_status on public.kalender_sponsors(status, created_at desc);

insert into public.kalender_sponsors (
  nama_sponsor, nama_pic, angkatan, whatsapp, posisi_slot, catatan, status
)
select
  'PT Danendra Pakindo Jaya',
  'Agus SBY - TM 95',
  1995,
  '+6280000000000',
  'Halaman Depan / Belakang',
  'Specialist: Offset Printing, Packaging & Corrugated',
  'disetujui'
where not exists (
  select 1 from public.kalender_sponsors where nama_sponsor = 'PT Danendra Pakindo Jaya'
);

alter table public.kalender_settings enable row level security;
alter table public.kalender_orders enable row level security;
alter table public.kalender_sponsors enable row level security;

revoke all on public.kalender_settings, public.kalender_orders, public.kalender_sponsors from public, anon, authenticated;
grant select, insert, update, delete on public.kalender_settings, public.kalender_orders, public.kalender_sponsors to service_role;

commit;
