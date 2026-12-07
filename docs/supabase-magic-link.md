# Konfigurasi login portal dan data Supabase

Portal mendukung tautan WhatsApp yang dikirim pengurus sebagai jalur sementara tanpa SMTP, atau tautan email Supabase setelah SMTP siap. Nomor saja tidak bisa dipakai untuk masuk. Setiap pengurus menggunakan akun individual.

## Environment production

Isi environment berikut di penyedia hosting, lalu buat ulang deployment:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<secret-server-only-key>
APP_URL=https://domain-produksi-anda.id
AUTH_SESSION_SECRET=<secret-acak-minimal-32-karakter>
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_AUTH_WHATSAPP_MANUAL=true
```

- `SUPABASE_SERVICE_ROLE_KEY` dan `AUTH_SESSION_SECRET` jangan pernah diberi prefix `NEXT_PUBLIC_`.
- Tanpa service role key, pendaftaran, konten, dan login gagal dengan pesan galat. Aplikasi tidak lagi menyimpan ke berkas lokal di produksi.
- Ganti `AUTH_SESSION_SECRET` saat rilis ini agar sesi lama (WhatsApp/kode pengurus) berakhir.
- `ADMIN_PASSKEY` tidak dipakai lagi dan dapat dihapus.

## Migrasi basis data

Jalankan berurutan di SQL Editor:

1. `supabase/schema.sql` (jika belum pernah).
2. `supabase/migrations/20261207_portal_data.sql`
3. `supabase/migrations/20261208_portal_auth.sql`
4. `supabase/migrations/20261209_portal_whatsapp_auth.sql`

Migrasi 2 sengaja gagal jika ada dua pendaftar dengan email atau nomor WhatsApp yang sama setelah dinormalisasi. Gabungkan atau hapus duplikat terlebih dahulu.

Konten CMS lama di `.data/cms.json` tidak terbaca di produksi. Salin melalui panel pengurus setelah migrasi, atau isi tabel `portal_cms_documents` dengan kunci `pengurus`, `settings`, `landing`, `lokers`, `beritas`.

Koordinasikan migrasi dan aktivasi deployment: migrasi 2–3 menutup akses langsung tabel publik. Jangan jalankan jauh sebelum cutover; siapkan deployment terlebih dahulu dan verifikasi pengurus dapat masuk segera setelah rilis.

## Akun pengurus individual

1. Tanpa SMTP, gunakan **Authentication → Users → Add user → Create new user**. Isi email milik pengurus dan kata sandi unik yang kuat, aktifkan **Auto Confirm User** hanya setelah identitasnya diverifikasi, lalu sampaikan kredensial lewat jalur privat. Jangan gunakan menu undang lewat email sebelum SMTP siap.
2. Daftarkan sebagai pengurus:

```sql
insert into public.portal_admins (user_id)
select id from auth.users where lower(email) = 'nama@domain.id';
```

Mencabut akses cukup dengan `delete from public.portal_admins where user_id = ...`; sesi pengurus tersebut langsung berakhir. Semua perubahan status, email, undangan, hapus data, dan konten tercatat di `public.portal_audit_log` dengan `actor` berupa ID pengguna pengurus.

## Alur sementara tanpa SMTP

1. Di Vercel, set `NEXT_PUBLIC_AUTH_WHATSAPP_MANUAL=true` untuk **Production**, lalu buat deployment baru. `APP_URL` harus cocok dengan domain portal yang dipakai anggota.
2. Pengurus masuk dari tab **Pengurus** menggunakan email dan kata sandi individual. Anggota dapat mendaftar tanpa email.
3. Setelah memverifikasi anggota dan memastikan nomor WhatsApp di profil cocok, buka **Buat tautan masuk** pada anggota yang disetujui. Buka percakapan ke nomor yang ditampilkan dan kirim secara manual. Jangan kirim ke grup atau bagikan URL pengiriman dari riwayat browser karena URL itu memuat tautan masuk.
4. Anggota membuka tautan dan memasukkan nomor yang terdaftar. Tautan berlaku 15 menit, sekali pakai. Membuat tautan baru membatalkan tautan sebelumnya. Menolak anggota atau mengganti nomor membatalkan tautan dan sesi WhatsApp.
5. Jika belum ada nomor sekretariat yang diumumkan, pengurus menghubungi anggota melalui nomor yang mereka berikan saat mendaftar.

## Pindah ke SMTP organisasi

1. **Authentication → URL Configuration**: atur **Site URL** ke domain production dan tambahkan `https://domain-produksi-anda.id/auth/confirm**` (dengan wildcard agar parameter `role` dan `next` diterima) sebagai Redirect URL.
2. Ubah template email agar memakai `token_hash` (aplikasi memverifikasinya di server). Alamat `redirect_to` dari aplikasi sudah memuat `role` dan `next`, jadi tautannya disambung dengan `&`:
   - **Magic Link**: `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Masuk ke IKA UMS</a>`
   - **Invite user**: `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite">Buka akses IKA UMS</a>`
3. Pasang SMTP organisasi dan uji pengiriman dari Supabase. Isi email terverifikasi untuk anggota yang mendaftar tanpa email sebelum mereka dipindahkan ke login email.
4. Ubah `NEXT_PUBLIC_AUTH_WHATSAPP_MANUAL=false` dan redeploy. Membuka atau membuat tautan WhatsApp tidak lagi memulai sesi baru; sesi yang masih aktif berakhir sesuai masa berlaku atau saat dicabut.

## Alur operasional email

1. Pendaftar wajib mengisi email saat mendaftar.
2. Pengurus menyetujui pendaftar di panel. Sistem mengirim undangan email dan menampilkan status **Terkirim** atau **Gagal** terpisah dari status keanggotaan; undangan gagal dapat dikirim ulang.
3. Anggota lama tanpa email: verifikasi identitasnya, lalu gunakan **Atur email login** pada baris pendaftar dan kirim undangan.
4. Menolak, menghapus, atau mengganti email anggota langsung mengakhiri sesi anggota tersebut.
