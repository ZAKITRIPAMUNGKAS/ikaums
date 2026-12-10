'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Navbar, Footer } from '@/components/Navigation';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { WILAYAH_JABODETABEK, FAKULTAS_PRODI_UMS, ANGKATAN_OPTIONS, normalizeIndonesianWhatsApp } from '@/data/ums-prodi';
import {
  CheckCircle2,
  Plus,
  Download,
  Users,
  Calendar,
  Settings,
  ShieldCheck,
  Trash2,
  Save,
  UserPlus,
  Phone,
  Mail,
  LogOut,
  MapPin,
  Search,
  Briefcase,
  Loader2,
  LayoutTemplate,
  Pencil,
  MessageCircle,
  Camera,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Clock,
  X,
  Copy,
  ExternalLink,
} from 'lucide-react';
import type {
  AgendaItem,
  PengurusData,
  KomunitasSettings,
  LandingContent,
  BeritaItem,
} from '@/lib/cms-store';

const AGENDA_JENIS_OPTIONS = [
  'Kopdar Wilayah',
  'Olahraga & Hobi',
  'Mentoring Alumni',
  'Info Kerja & Usaha',
  'Bakti Sosial',
  'Lainnya',
] as const;

const AGENDA_STATUS_OPTIONS = [
  'Cek Minat / Tentative',
  'Terjadwal',
  'Penuh',
  'Selesai',
] as const;
import { type LokerItem } from '@/data/loker';
import { AdminToast, type AdminToastMessage, type AdminToastTone } from '@/components/admin/AdminToast';
import { AdminTabs } from '@/components/admin/AdminTabs';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { DataError, DataLoading, FormAlert } from '@/components/admin/AdminFeedback';
import { InvitationStatus, type InviteStatus } from '@/components/admin/InvitationStatus';
import { EmailLoginDialog, type EmailLoginTarget } from '@/components/admin/EmailLoginDialog';
import { ManualLinkDialog, type ManualLinkTarget } from '@/components/admin/ManualLinkDialog';
import { MANUAL_WHATSAPP_AUTH } from '@/lib/config';

interface PendaftarItem {
  id: string;
  namaLengkap: string;
  angkatan: number;
  prodi: string;
  wilayah: string;
  whatsapp: string;
  email?: string;
  pekerjaan?: string;
  perusahaan?: string;
  siapMentoring: boolean;
  tampilDiDirektori: boolean;
  status: 'menunggu' | 'disetujui' | 'ditolak';
  inviteStatus?: InviteStatus;
  createdAt: string;
}

type AdminTabId = 'pendaftar' | 'agenda' | 'loker' | 'berita' | 'pengurus' | 'landing' | 'settings';
type LoadState = 'loading' | 'ready' | 'error';
type PendaftarSort = 'terbaru' | 'terlama' | 'nama';
type StatusFilter = 'semua' | PendaftarItem['status'];
type ActionResult = { ok: boolean; message: string };

interface ConfirmRequest {
  key: string;
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  action: () => Promise<ActionResult>;
}

interface ContentPayload {
  agendas?: AgendaItem[];
  lokers?: LokerItem[];
  beritas?: BeritaItem[];
  pengurus?: PengurusData;
  settings?: KomunitasSettings;
  landing?: LandingContent;
}

interface ApiBody extends ContentPayload {
  success?: boolean;
  error?: string;
  message?: string;
  items?: PendaftarItem[];
  item?: Partial<PendaftarItem>;
  inviteStatus?: string;
  invitationStatus?: string;
}

const PENDAFTAR_PAGE_SIZE = 10;

class LoadError extends Error {}

const NETWORK_LOAD_MESSAGE = 'Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.';

async function readJson(res: Response): Promise<ApiBody | null> {
  return (await res.json().catch(() => null)) as ApiBody | null;
}

function parseInviteStatus(body: ApiBody | null): InviteStatus | undefined {
  const value = body?.inviteStatus ?? body?.invitationStatus;
  return value === 'sent' || value === 'failed' || value === 'not_sent' ? value : undefined;
}

async function fetchPendaftarItems(): Promise<PendaftarItem[]> {
  const res = await fetch('/api/pendaftaran');
  const body = await readJson(res);
  if (!res.ok) throw new LoadError(body?.error || `Server menolak permintaan (status ${res.status}).`);
  if (!body || !Array.isArray(body.items)) throw new LoadError('Format data pendaftar dari server tidak dikenali.');
  return body.items;
}

async function fetchContent(): Promise<ContentPayload> {
  const res = await fetch('/api/admin/content');
  const body = await readJson(res);
  if (!res.ok) throw new LoadError(body?.error || `Server menolak permintaan (status ${res.status}).`);
  if (!body) throw new LoadError('Format data konten dari server tidak dikenali.');
  return body;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0, januari: 0, feb: 1, februari: 1, mar: 2, maret: 2, apr: 3, april: 3,
  mei: 4, jun: 5, juni: 5, jul: 6, juli: 6, agu: 7, agt: 7, agustus: 7,
  sep: 8, sept: 8, september: 8, okt: 9, oktober: 9, nov: 10, november: 10, des: 11, desember: 11,
};

/** Agenda dates are free text ("Sabtu, 28 Nov 2026"); unparseable dates are treated as still active. */
function isAgendaUpcoming(text: string, today: Date): boolean {
  const match = text.match(/(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})/);
  if (!match) return true;
  const month = MONTH_INDEX[match[2].toLowerCase()];
  if (month === undefined) return true;
  return new Date(Number(match[3]), month, Number(match[1])) >= today;
}

function formatRegistrationDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

const adminFieldClass =
  'w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10 focus:outline-hidden';

const adminLabelClass = 'block text-xs font-bold text-[#0C2340] mb-1.5 uppercase';

const BLANK_AGENDA = {
  judul: '',
  jenis: 'Kopdar Wilayah',
  tanggalWIB: '',
  jamWIB: '09.00 - 12.00 WIB',
  wilayah: 'Lintas Wilayah / Jabodetabek',
  lokasi: '',
  deskripsi: '',
  mapsUrl: '',
  gambar: '',
  status: 'Cek Minat / Tentative',
  kapasitas: 20,
  penanggungJawab: 'Pengurus IKA UMS Jabodetabek',
};

interface AdminRsvpParticipant {
  id: string;
  nama: string;
  angkatan: number;
  wilayah: string;
  whatsapp?: string;
  catatan?: string;
  createdAt: string;
}

const BLANK_LOKER = {
  posisi: '',
  perusahaan: '',
  industri: 'Teknologi Informasi & Software',
  wilayah: 'Jakarta Selatan',
  tipeKerja: 'Penuh Waktu' as LokerItem['tipeKerja'],
  sistemKerja: 'Hybrid' as LokerItem['sistemKerja'],
  gajiPerkiraan: '',
  alumniRujukan: '',
  kualifikasi: '',
  deskripsi: '',
  kontakLamar: '',
  linkLamar: '',
  status: 'Aktif' as LokerItem['status'],
};

const BLANK_BERITA = {
  judul: '',
  kategori: 'Kopdar & Temu Alumni',
  tanggal: '',
  wilayah: 'Jakarta Pusat',
  ringkasan: '',
  konten: '',
  fotoUrl: '',
  captionFoto: '',
  penulis: 'Pengurus IKA UMS Jabodetabek',
  published: true,
};

export default function AdminDashboardClient() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTabId>('pendaftar');
  const [toast, setToast] = useState<(AdminToastMessage & { inModal: boolean }) | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendaftarState, setPendaftarState] = useState<LoadState>('loading');
  const [contentState, setContentState] = useState<LoadState>('loading');
  const [pendaftarError, setPendaftarError] = useState<string | null>(null);
  const [contentError, setContentError] = useState<string | null>(null);
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [emailTarget, setEmailTarget] = useState<EmailLoginTarget | null>(null);
  const [manualLinkTarget, setManualLinkTarget] = useState<ManualLinkTarget | null>(null);
  const [emailSaved, setEmailSaved] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [contentConflict, setContentConflict] = useState(false);
  const [today] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const toastTimer = useRef(0);
  const toastSeq = useRef(0);
  const modalOpenRef = useRef(false);
  const pendingRef = useRef<Set<string>>(new Set());

  // 1. Data Pendaftar
  const [pendaftarList, setPendaftarList] = useState<PendaftarItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'semua' | 'menunggu' | 'disetujui' | 'ditolak'>('semua');
  const [wilayahFilter, setWilayahFilter] = useState<string>('semua');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<PendaftarSort>('terbaru');
  const [page, setPage] = useState(1);

  // 2. Data Agenda / Kopdar
  const [agendaList, setAgendaList] = useState<AgendaItem[]>([]);

  // 3. Data Loker / Peluang Karier
  const [lokerList, setLokerList] = useState<LokerItem[]>([]);
  const [lokerSearch, setLokerSearch] = useState<string>('');
  const [lokerWilayahFilter, setLokerWilayahFilter] = useState<string>('semua');

  // 4. Data Dokumentasi & Berita
  const [beritaList, setBeritaList] = useState<BeritaItem[]>([]);
  const [beritaSearch, setBeritaSearch] = useState<string>('');
  const [beritaKategoriFilter, setBeritaKategoriFilter] = useState<string>('semua');

  // 5. Data Pengurus & Korwil
  const [pengurusData, setPengurusData] = useState<PengurusData | null>(null);

  // 6. Data Settings Komunitas
  const [settingsData, setSettingsData] = useState<KomunitasSettings | null>(null);

  // 7. Data Konten Beranda (landing page)
  const [landingData, setLandingData] = useState<LandingContent | null>(null);

  // Modals
  const [manualAlumniOpen, setManualAlumniOpen] = useState(false);
  const [agendaModalOpen, setAgendaModalOpen] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [kalenderSettings, setKalenderSettings] = useState({
    judul: 'Kalender Dinding IKA UMS Jakarta Raya 2027',
    deskripsi: '',
    harga_satuan: 50000,
    info_ongkir: '',
    bank_nama: '',
    bank_rekening: '',
    bank_atas_nama: '',
    batas_pesan: '',
    aktif: true,
  });
  const [kalenderOrders, setKalenderOrders] = useState<Array<{
    id: string;
    nama_lengkap: string;
    angkatan: number;
    prodi: string;
    wilayah: string;
    whatsapp: string;
    jumlah: number;
    tipe_alamat: string;
    alamat_lengkap: string;
    catatan: string | null;
    total_nominal: number;
    bukti_url: string | null;
    status: string;
    created_at: string;
  }>>([]);
  const [kalenderSponsors, setKalenderSponsors] = useState<Array<{
    id: string;
    nama_sponsor: string;
    nama_pic: string;
    angkatan: number | null;
    whatsapp: string;
    posisi_slot: string;
    nominal_dukungan: number | null;
    logo_url: string | null;
    catatan: string | null;
    status: string;
  }>>([]);
  const [rsvpParticipants, setRsvpParticipants] = useState<Record<string, AdminRsvpParticipant[]>>({});
  const [rsvpDialogAgenda, setRsvpDialogAgenda] = useState<AgendaItem | null>(null);
  const [lokerModalOpen, setLokerModalOpen] = useState(false);
  const [beritaModalOpen, setBeritaModalOpen] = useState(false);
  const [editingAgendaId, setEditingAgendaId] = useState<string | null>(null);
  const [editingLokerId, setEditingLokerId] = useState<string | null>(null);
  const [editingBeritaId, setEditingBeritaId] = useState<string | null>(null);
  const [fotoUploadLoading, setFotoUploadLoading] = useState(false);

  // Form State: Tambah/Ubah Berita
  const [newBerita, setNewBerita] = useState<typeof BLANK_BERITA>({ ...BLANK_BERITA });

  // Form State: Tambah Loker Baru
  const [newLoker, setNewLoker] = useState<{
    posisi: string;
    perusahaan: string;
    industri: string;
    wilayah: string;
    tipeKerja: LokerItem['tipeKerja'];
    sistemKerja: LokerItem['sistemKerja'];
    gajiPerkiraan: string;
    alumniRujukan: string;
    kualifikasi: string;
    deskripsi: string;
    kontakLamar: string;
    linkLamar: string;
    status: LokerItem['status'];
  }>({
    ...BLANK_LOKER,
  });

  // Form State: Tambah Alumni Manual
  const [newAlumni, setNewAlumni] = useState({
    namaLengkap: '',
    angkatan: 2020,
    prodi: 'Informatika',
    wilayah: 'Jakarta Selatan',
    whatsapp: '',
    email: '',
    pekerjaan: '',
    perusahaan: '',
    siapMentoring: false,
    tampilDiDirektori: true,
    status: 'disetujui' as const,
  });

  // Form State: Tambah Agenda Baru
  const [newAgenda, setNewAgenda] = useState({ ...BLANK_AGENDA });

  // Notifikasi: sukses/peringatan hilang otomatis, galat bertahan sampai ditutup
  const dismissToast = useCallback(() => {
    clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, tone: AdminToastTone = 'success') => {
    clearTimeout(toastTimer.current);
    toastSeq.current += 1;
    const id = toastSeq.current;
    setToast({ id, message, tone, inModal: modalOpenRef.current });
    toastTimer.current =
      tone === 'error' ? 0 : window.setTimeout(() => setToast((prev) => (prev?.id === id ? null : prev)), 6000);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const modalOpen =
    manualAlumniOpen || agendaModalOpen || lokerModalOpen || beritaModalOpen || confirmRequest !== null || emailTarget !== null;
  useEffect(() => {
    modalOpenRef.current = modalOpen;
  }, [modalOpen]);

  // Galat yang terjadi saat modal terbuka juga ditampilkan di dalam modal (live region halaman disembunyikan dari pembaca layar)
  const modalError = modalOpen && toast?.tone === 'error' && toast.inModal ? toast.message : null;
  const dialogChange = (setter: (open: boolean) => void) => (open: boolean) => {
    setter(open);
    if (!open) setToast((prev) => (prev && prev.inModal && prev.tone === 'error' ? null : prev));
  };

  // Cegah aksi ganda: satu kunci hanya boleh berjalan satu kali pada satu waktu
  const runExclusive = useCallback(async (key: string, task: () => Promise<void>) => {
    if (pendingRef.current.has(key)) return;
    pendingRef.current.add(key);
    setPendingKeys([...pendingRef.current]);
    try {
      await task();
    } finally {
      pendingRef.current.delete(key);
      setPendingKeys([...pendingRef.current]);
    }
  }, []);
  const isPending = (key: string) => pendingKeys.includes(key);

  // Muat data pendaftar & konten CMS (terpisah agar galat satu sumber tidak menyamar sebagai data kosong)
  const applyPendaftar = useCallback((items: PendaftarItem[]) => {
    setPendaftarList(items);
    setPendaftarError(null);
    setPendaftarState('ready');
  }, []);
  const failPendaftar = useCallback((error: unknown) => {
    setPendaftarError(error instanceof LoadError ? error.message : NETWORK_LOAD_MESSAGE);
    setPendaftarState('error');
  }, []);
  const applyContent = useCallback((data: ContentPayload) => {
    if (Array.isArray(data.agendas)) setAgendaList(data.agendas);
    if (Array.isArray(data.lokers)) setLokerList(data.lokers);
    if (Array.isArray(data.beritas)) setBeritaList(data.beritas);
    if (data.pengurus) setPengurusData(data.pengurus);
    if (data.settings) setSettingsData(data.settings);
    if (data.landing) setLandingData(data.landing);
    setContentError(null);
    setContentState('ready');
  }, []);
  const failContent = useCallback((error: unknown) => {
    setContentError(error instanceof LoadError ? error.message : NETWORK_LOAD_MESSAGE);
    setContentState('error');
  }, []);

  const loadPendaftar = async (silent: boolean): Promise<boolean> => {
    try {
      applyPendaftar(await fetchPendaftarItems());
      return true;
    } catch (error) {
      if (!silent) failPendaftar(error);
      return false;
    }
  };

  const loadContent = async (silent: boolean): Promise<boolean> => {
    try {
      applyContent(await fetchContent());
      return true;
    } catch (error) {
      if (!silent) failContent(error);
      return false;
    }
  };

  useEffect(() => {
    fetchPendaftarItems().then(applyPendaftar, failPendaftar);
    fetchContent().then((data) => {
      applyContent(data);
      fetch('/api/kegiatan/rsvp')
        .then((r) => (r.ok ? r.json() : null))
        .then((rsvp) => {
          if (rsvp?.participants) setRsvpParticipants(rsvp.participants);
        })
        .catch(() => {});
      fetch('/api/kalender')
        .then((r) => (r.ok ? r.json() : null))
        .then((kal) => {
          if (kal?.settings) setKalenderSettings(kal.settings);
          if (Array.isArray(kal?.orders)) setKalenderOrders(kal.orders);
          if (Array.isArray(kal?.allSponsors)) setKalenderSponsors(kal.allSponsors);
        })
        .catch(() => {});
    }, failContent);
  }, [applyPendaftar, failPendaftar, applyContent, failContent]);

  const retryPendaftar = () => {
    setPendaftarState('loading');
    void loadPendaftar(false);
  };
  const retryContent = () => {
    setContentState('loading');
    void loadContent(false);
  };

  const refreshPendaftar = async () => {
    setIsRefreshing(true);
    const ok = await loadPendaftar(true);
    setIsRefreshing(false);
    return ok;
  };
  const refreshContent = async () => {
    setIsRefreshing(true);
    const ok = await loadContent(true);
    setIsRefreshing(false);
    return ok;
  };

  // Galat penyimpanan konten; 409 berarti pengurus lain mengubah konten lebih dulu
  const reportContentError = (res: Response, data: ApiBody | null, fallback: string) => {
    if (res.status === 409) setContentConflict(true);
    showToast(data?.error || fallback, 'error');
  };
  const reloadContent = () =>
    runExclusive('reload-content', async () => {
      const ok = await refreshContent();
      if (ok) {
        setContentConflict(false);
        showToast('Konten terbaru berhasil dimuat.');
      } else {
        showToast('Konten gagal dimuat ulang. Coba lagi.', 'error');
      }
    });

  const notifySaved = (message: string, refreshed: boolean) =>
    showToast(
      refreshed ? message : `${message} Namun daftar belum dapat disegarkan; muat ulang halaman.`,
      refreshed ? 'success' : 'warning'
    );

  // Konfirmasi aksi destruktif lewat modal yang dapat diakses
  const runConfirm = () => {
    const request = confirmRequest;
    if (!request) return;
    void runExclusive(request.key, async () => {
      const result = await request.action();
      if (result.ok) {
        setConfirmRequest(null);
        setConfirmError(null);
        showToast(result.message);
      } else {
        setConfirmError(result.message);
      }
    });
  };
  const cancelConfirm = () => {
    setConfirmRequest(null);
    setConfirmError(null);
  };

  const requestContentDelete = (opts: {
    key: string;
    title: string;
    description: string;
    type: 'agenda-delete' | 'loker-delete' | 'berita-delete';
    id: string;
    success: string;
    failure: string;
    onDeleted: () => void;
  }) => {
    setConfirmError(null);
    setConfirmRequest({
      key: opts.key,
      title: opts.title,
      description: opts.description,
      confirmLabel: 'Hapus',
      pendingLabel: 'Menghapus...',
      action: async () => {
        try {
          const res = await fetch('/api/admin/content', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: opts.type, id: opts.id }),
          });
          if (res.ok) {
            opts.onDeleted();
            return { ok: true, message: opts.success };
          }
          const data = await readJson(res);
          if (res.status === 409) setContentConflict(true);
          return { ok: false, message: data?.error || opts.failure };
        } catch {
          return { ok: false, message: 'Terjadi kendala jaringan. Data belum dihapus.' };
        }
      },
    });
  };

  // Handler: Verifikasi Status Pendaftar
  const handleUpdateStatus = (id: string, status: 'disetujui' | 'ditolak' | 'menunggu') =>
    runExclusive(`pendaftar:${id}`, async () => {
      try {
        const res = await fetch('/api/pendaftaran', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, status }),
        });
        const data = await readJson(res);
        const invite = parseInviteStatus(data);
        if (!res.ok || data?.success === false) {
          showToast(data?.error || 'Gagal memperbarui status pendaftar.', 'error');
          return;
        }
        setPendaftarList((prev) =>
          prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...(data?.item && data.item.id === id ? data.item : {}),
                  status,
                  ...(invite ? { inviteStatus: invite } : {}),
                }
              : item
          )
        );
        showToast(
          MANUAL_WHATSAPP_AUTH && status === 'disetujui'
            ? 'Pendaftar disetujui. Buat tautan masuk untuk dikirim manual lewat WhatsApp.'
            : data?.message || `Status alumni berhasil diubah menjadi: ${status}.`,
          invite === 'failed' && !MANUAL_WHATSAPP_AUTH ? 'warning' : 'success'
        );
      } catch {
        showToast('Terjadi kendala jaringan. Status belum berubah.', 'error');
      }
    });

  // Kirim (ulang) undangan email, terpisah dari status persetujuan
  const sendInvitation = async (id: string): Promise<ActionResult> => {
    try {
      const res = await fetch('/api/pendaftaran', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'resend-invitation' }),
      });
      const data = await readJson(res);
      const invite = parseInviteStatus(data);
      if (invite) {
        setPendaftarList((prev) => prev.map((item) => (item.id === id ? { ...item, inviteStatus: invite } : item)));
      }
      if (!res.ok || data?.success === false) {
        return { ok: false, message: data?.error || 'Undangan email gagal dikirim ulang.' };
      }
      return { ok: true, message: data?.message || 'Undangan email berhasil dikirim ulang.' };
    } catch {
      return { ok: false, message: 'Terjadi kendala jaringan. Undangan belum dikirim.' };
    }
  };
  const handleResendInvitation = (id: string) =>
    runExclusive(`pendaftar:${id}`, async () => {
      const result = await sendInvitation(id);
      showToast(result.message, result.ok ? 'success' : 'error');
    });

  // Handler: Hapus Data Pendaftar (setelah konfirmasi)
  const requestDeletePendaftar = (id: string, nama: string) => {
    setConfirmError(null);
    setConfirmRequest({
      key: `pendaftar:${id}`,
      title: 'Hapus data pendaftar?',
      description: `Data "${nama}" akan dihapus permanen dan tidak dapat dikembalikan.`,
      confirmLabel: 'Hapus Data',
      pendingLabel: 'Menghapus...',
      action: async () => {
        try {
          const res = await fetch('/api/pendaftaran', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id }),
          });
          const data = await readJson(res);
          if (res.ok && data?.success !== false) {
            setPendaftarList((prev) => prev.filter((item) => item.id !== id));
            return { ok: true, message: 'Data pendaftar berhasil dihapus.' };
          }
          return { ok: false, message: data?.error || 'Gagal menghapus data pendaftar.' };
        } catch {
          return { ok: false, message: 'Terjadi kendala jaringan. Data belum dihapus.' };
        }
      },
    });
  };

  // Atur email login (anggota lama yang hanya punya WhatsApp)
  const openEmailDialog = (item: PendaftarItem) => {
    setEmailError(null);
    setEmailSaved(false);
    setEmailTarget({
      id: item.id,
      nama: item.namaLengkap,
      email: item.email ?? '',
      canResend: item.status === 'disetujui',
    });
  };
  const closeEmailDialog = () => {
    setEmailTarget(null);
    setEmailSaved(false);
    setEmailError(null);
  };
  const handleSetEmail = (email: string) => {
    const target = emailTarget;
    if (!target) return;
    void runExclusive(`pendaftar:${target.id}`, async () => {
      setEmailError(null);
      try {
        const res = await fetch('/api/pendaftaran', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: target.id, action: 'set-email', email }),
        });
        const data = await readJson(res);
        if (!res.ok || data?.success === false) {
          setEmailError(
            data?.error ||
              (res.status === 409
                ? 'Email sudah dipakai anggota lain.'
                : res.status === 400 || res.status === 422
                  ? 'Format email tidak valid.'
                  : 'Gagal menyimpan email login.')
          );
          return;
        }
        const invite = parseInviteStatus(data);
        setPendaftarList((prev) =>
          prev.map((item) =>
            item.id === target.id
              ? {
                  ...item,
                  email,
                  ...(data?.item && data.item.id === target.id ? data.item : {}),
                  ...(invite ? { inviteStatus: invite } : {}),
                }
              : item
          )
        );
        setEmailTarget({ ...target, email: data?.item?.email ?? email });
        setEmailSaved(true);
      } catch {
        setEmailError('Terjadi kendala jaringan. Email belum tersimpan.');
      }
    });
  };
  const handleResendFromEmailDialog = () => {
    const target = emailTarget;
    if (!target) return;
    void runExclusive(`pendaftar:${target.id}`, async () => {
      setEmailError(null);
      const result = await sendInvitation(target.id);
      if (result.ok) {
        closeEmailDialog();
        showToast(result.message);
      } else {
        setEmailError(result.message);
      }
    });
  };

  // Handler: Simpan Alumni Manual
  const saveManualAlumni = async () => {
    const cleanWa = normalizeIndonesianWhatsApp(newAlumni.whatsapp);
    if (!cleanWa) {
      showToast('Nomor WhatsApp Indonesia tidak valid.', 'error');
      return;
    }

    try {
      const res = await fetch('/api/pendaftaran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newAlumni,
          whatsapp: cleanWa,
          agreeConsent: true,
        }),
      });
      const data = await readJson(res);
      if (res.ok && data?.success) {
        setManualAlumniOpen(false);
        setNewAlumni({
          namaLengkap: '',
          angkatan: 2020,
          prodi: 'Informatika',
          wilayah: 'Jakarta Selatan',
          whatsapp: '',
          email: '',
          pekerjaan: '',
          perusahaan: '',
          siapMentoring: false,
          tampilDiDirektori: true,
          status: 'disetujui',
        });
        notifySaved('Data alumni berhasil ditambahkan.', await refreshPendaftar());
      } else {
        showToast(data?.error || 'Gagal menyimpan data alumni.', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan. Data alumni belum tersimpan.', 'error');
    }
  };
  const handleSaveManualAlumni = (e: React.FormEvent) => {
    e.preventDefault();
    void runExclusive('save-alumni', saveManualAlumni);
  };

  // Buka modal: tambah / ubah jadwal
  const openAgendaCreate = () => {
    setEditingAgendaId(null);
    setNewAgenda({ ...BLANK_AGENDA });
    setAgendaModalOpen(true);
  };

  const openAgendaEdit = (agenda: AgendaItem) => {
    setEditingAgendaId(agenda.id);
    setNewAgenda({
      judul: agenda.judul,
      jenis: agenda.jenis,
      tanggalWIB: agenda.tanggalWIB,
      jamWIB: agenda.jamWIB ?? '',
      wilayah: agenda.wilayah,
      lokasi: agenda.lokasi,
      deskripsi: agenda.deskripsi ?? '',
      mapsUrl: agenda.mapsUrl ?? '',
      gambar: agenda.gambar ?? '',
      status: agenda.status ?? 'Terjadwal',
      kapasitas: agenda.kapasitas,
      penanggungJawab: agenda.penanggungJawab ?? '',
    });
    setAgendaModalOpen(true);
  };

  const copyAgendaWa = async (agenda: AgendaItem) => {
    const lines = [
      `*${agenda.judul.toUpperCase()}*`,
      agenda.deskripsi ? `\n${agenda.deskripsi}` : '',
      `\n📅 *Hari/Tanggal:* ${agenda.tanggalWIB}`,
      agenda.jamWIB ? `⏰ *Waktu:* ${agenda.jamWIB}` : '',
      `📍 *Tempat:* ${agenda.lokasi} (${agenda.wilayah})`,
      agenda.mapsUrl ? `\nMaps:\n${agenda.mapsUrl}` : '',
      `\nNgelist minat di portal:\n${window.location.origin}/kegiatan`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Format pengumuman WA berhasil disalin.');
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  const handleUploadAgendaBanner = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran gambar maksimal 2 MB.', 'error');
      return;
    }
    setUploadingBanner(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        showToast(data.error || 'Gagal mengunggah gambar banner.', 'error');
        return;
      }
      setNewAgenda((prev) => ({ ...prev, gambar: data.url }));
      showToast('Banner acara berhasil diunggah.');
    } catch {
      showToast('Terjadi kendala jaringan saat mengunggah gambar.', 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const copyRsvpListWa = async (agenda: AgendaItem, list: AdminRsvpParticipant[]) => {
    const lines = [
      `*LIST PESERTA: ${agenda.judul}*`,
      `(${list.length}/${agenda.kapasitas} peserta)`,
      '',
      ...list.map((p, idx) => `${idx + 1}. ${p.nama} (${p.angkatan}) - ${p.wilayah}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Daftar peserta berhasil disalin untuk WA.');
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  // Handler: Simpan Agenda Baru / Perubahan Agenda
  const saveAgenda = async () => {
    if (!newAgenda.judul.trim() || !newAgenda.tanggalWIB.trim() || !newAgenda.lokasi.trim()) {
      showToast('Judul, tanggal, dan lokasi agenda wajib diisi.', 'error');
      return;
    }

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'agenda',
          data: { ...newAgenda, id: editingAgendaId || undefined },
        }),
      });
      const data = await readJson(res);
      if (res.ok && data?.success) {
        const message = editingAgendaId
          ? 'Perubahan jadwal berhasil disimpan.'
          : 'Jadwal kopdar baru berhasil disimpan.';
        setAgendaModalOpen(false);
        setEditingAgendaId(null);
        setNewAgenda({ ...BLANK_AGENDA });
        notifySaved(message, await refreshContent());
      } else {
        reportContentError(res, data, 'Gagal menyimpan jadwal.');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan. Jadwal belum tersimpan.', 'error');
    }
  };
  const handleSaveAgenda = (e: React.FormEvent) => {
    e.preventDefault();
    void runExclusive('save-agenda', saveAgenda);
  };

  // Handler: Hapus Agenda (setelah konfirmasi)
  const requestDeleteAgenda = (agenda: AgendaItem) =>
    requestContentDelete({
      key: `agenda:${agenda.id}`,
      title: 'Hapus jadwal kegiatan?',
      description: `Jadwal "${agenda.judul}" akan dihapus permanen dan tidak dapat dikembalikan.`,
      type: 'agenda-delete',
      id: agenda.id,
      success: 'Jadwal kegiatan berhasil dihapus.',
      failure: 'Gagal menghapus jadwal.',
      onDeleted: () => setAgendaList((prev) => prev.filter((a) => a.id !== agenda.id)),
    });

  // Buka modal: tambah / ubah lowongan
  const openLokerCreate = () => {
    setEditingLokerId(null);
    setNewLoker({ ...BLANK_LOKER });
    setLokerModalOpen(true);
  };

  const openLokerEdit = (loker: LokerItem) => {
    setEditingLokerId(loker.id);
    setNewLoker({
      posisi: loker.posisi,
      perusahaan: loker.perusahaan,
      industri: loker.industri,
      wilayah: loker.wilayah,
      tipeKerja: loker.tipeKerja,
      sistemKerja: loker.sistemKerja,
      gajiPerkiraan: loker.gajiPerkiraan ?? '',
      alumniRujukan: loker.alumniRujukan ?? '',
      kualifikasi: (loker.kualifikasi ?? []).join('\n'),
      deskripsi: loker.deskripsi ?? '',
      kontakLamar: loker.kontakLamar ?? '',
      linkLamar: loker.linkLamar ?? '',
      status: loker.status,
    });
    setLokerModalOpen(true);
  };

  // Handler: Simpan Loker Baru / Perubahan Loker
  const saveLoker = async () => {
    try {
      const kualifikasiArray = newLoker.kualifikasi
        .split('\n')
        .map((k) => k.replace(/^[•\-\s]+/, '').trim())
        .filter(Boolean);

      const dataToSend = {
        ...newLoker,
        id: editingLokerId || undefined,
        kualifikasi: kualifikasiArray.length > 0 ? kualifikasiArray : ['Kualifikasi relevan bagi alumni'],
        gajiPerkiraan: newLoker.gajiPerkiraan.trim() || undefined,
        alumniRujukan: newLoker.alumniRujukan.trim() || undefined,
        linkLamar: newLoker.linkLamar.trim() || undefined,
      };

      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'loker',
          data: dataToSend,
        }),
      });

      if (res.ok) {
        const message = editingLokerId
          ? 'Perubahan info lowongan kerja berhasil disimpan.'
          : 'Info lowongan kerja berhasil disimpan dan diterbitkan.';
        setLokerModalOpen(false);
        setEditingLokerId(null);
        setNewLoker({ ...BLANK_LOKER });
        notifySaved(message, await refreshContent());
      } else {
        const data = await readJson(res);
        reportContentError(res, data, 'Gagal menerbitkan lowongan kerja.');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan. Lowongan belum tersimpan.', 'error');
    }
  };
  const handleSaveLoker = (e: React.FormEvent) => {
    e.preventDefault();
    void runExclusive('save-loker', saveLoker);
  };

  // Handler: Hapus Loker (setelah konfirmasi)
  const requestDeleteLoker = (loker: LokerItem) =>
    requestContentDelete({
      key: `loker:${loker.id}`,
      title: 'Hapus info lowongan kerja?',
      description: `Lowongan "${loker.posisi}" di ${loker.perusahaan} akan dihapus permanen dan tidak dapat dikembalikan.`,
      type: 'loker-delete',
      id: loker.id,
      success: 'Info lowongan kerja berhasil dihapus.',
      failure: 'Gagal menghapus lowongan kerja.',
      onDeleted: () => setLokerList((prev) => prev.filter((item) => item.id !== loker.id)),
    });

  // Handler Buka Modal Berita
  const openBeritaCreate = () => {
    setEditingBeritaId(null);
    setNewBerita({
      ...BLANK_BERITA,
      tanggal: new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    });
    setBeritaModalOpen(true);
  };

  const openBeritaEdit = (item: BeritaItem) => {
    setEditingBeritaId(item.id);
    setNewBerita({
      judul: item.judul,
      kategori: item.kategori,
      tanggal: item.tanggal,
      wilayah: item.wilayah || 'Jakarta Pusat',
      ringkasan: item.ringkasan,
      konten: item.konten,
      fotoUrl: item.fotoUrl || '',
      captionFoto: item.captionFoto || '',
      penulis: item.penulis || 'Pengurus IKA UMS Jabodetabek',
      published: item.published ?? true,
    });
    setBeritaModalOpen(true);
  };

  const saveBerita = async () => {
    if (!newBerita.judul.trim()) {
      showToast('Judul dokumentasi/berita wajib diisi.', 'error');
      return;
    }
    if (!newBerita.ringkasan.trim()) {
      showToast('Ringkasan singkat wajib diisi.', 'error');
      return;
    }

    try {
      const dataToSend = {
        ...(editingBeritaId ? { id: editingBeritaId } : {}),
        ...newBerita,
      };

      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'berita',
          data: dataToSend,
        }),
      });

      if (res.ok) {
        const message = editingBeritaId
          ? 'Perubahan berita & dokumentasi berhasil disimpan.'
          : 'Berita & dokumentasi kegiatan berhasil diterbitkan.';
        setBeritaModalOpen(false);
        setEditingBeritaId(null);
        setNewBerita({ ...BLANK_BERITA });
        notifySaved(message, await refreshContent());
      } else {
        const data = await readJson(res);
        reportContentError(res, data, 'Gagal menyimpan berita & dokumentasi.');
      }
    } catch {
      showToast('Terjadi kendala jaringan. Berita belum tersimpan.', 'error');
    }
  };
  const handleSaveBerita = (e: React.FormEvent) => {
    e.preventDefault();
    void runExclusive('save-berita', saveBerita);
  };

  const requestDeleteBerita = (item: BeritaItem) =>
    requestContentDelete({
      key: `berita:${item.id}`,
      title: 'Hapus dokumentasi/berita?',
      description: `"${item.judul}" akan dihapus permanen dan tidak dapat dikembalikan.`,
      type: 'berita-delete',
      id: item.id,
      success: 'Dokumentasi/berita berhasil dihapus.',
      failure: 'Gagal menghapus berita.',
      onDeleted: () => setBeritaList((prev) => prev.filter((b) => b.id !== item.id)),
    });

  const handleTogglePublishBerita = (item: BeritaItem) =>
    runExclusive(`berita:${item.id}`, async () => {
      try {
        const updated = { ...item, published: !item.published };
        const res = await fetch('/api/admin/content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'berita',
            data: updated,
          }),
        });
        if (res.ok) {
          setBeritaList((prev) => prev.map((b) => (b.id === item.id ? updated : b)));
          showToast(
            updated.published
              ? 'Dokumentasi kini tayang di web publik.'
              : 'Dokumentasi diubah menjadi draft internal.'
          );
        } else {
          const data = await readJson(res);
          reportContentError(res, data, 'Gagal mengubah status publikasi.');
        }
      } catch {
        showToast('Terjadi kendala jaringan. Status publikasi belum berubah.', 'error');
      }
    });

  const handleBeritaPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Format berkas harus berupa gambar (JPG, PNG, atau WebP).', 'error');
      return;
    }

    setFotoUploadLoading(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = document.createElement('img');
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1200;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.82);
          setNewBerita((prev) => ({ ...prev, fotoUrl: compressedBase64 }));
          showToast('Foto dokumentasi berhasil dipilih & dioptimalkan.');
        }
        setFotoUploadLoading(false);
      };
      img.onerror = () => {
        setFotoUploadLoading(false);
        showToast('Gagal memproses gambar.', 'error');
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Handler: Simpan Data Pengurus
  const savePengurus = async () => {
    if (!pengurusData) return;

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'pengurus',
          data: pengurusData,
        }),
      });
      if (res.ok) {
        showToast('Susunan pengurus dan 9 koordinator wilayah berhasil disimpan.');
      } else {
        const data = await readJson(res);
        reportContentError(res, data, 'Gagal menyimpan data pengurus.');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan. Data pengurus belum tersimpan.', 'error');
    }
  };
  const handleSavePengurus = (e: React.FormEvent) => {
    e.preventDefault();
    void runExclusive('save-pengurus', savePengurus);
  };

  // Handler: Simpan Pengaturan Komunitas
  const saveSettings = async () => {
    if (!settingsData) return;

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'settings',
          data: settingsData,
        }),
      });
      if (res.ok) {
        showToast('Pengaturan informasi kontak & organisasi berhasil disimpan.');
      } else {
        const data = await readJson(res);
        reportContentError(res, data, 'Gagal menyimpan pengaturan.');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan. Pengaturan belum tersimpan.', 'error');
    }
  };
  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    void runExclusive('save-settings', saveSettings);
  };

  // Handler: Simpan Konten Beranda
  const saveLanding = async () => {
    if (!landingData) return;

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'landing',
          data: landingData,
        }),
      });
      if (res.ok) {
        showToast('Konten beranda berhasil disimpan dan langsung tampil di halaman utama.');
      } else {
        const data = await readJson(res);
        reportContentError(res, data, 'Gagal menyimpan konten beranda.');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan. Konten beranda belum tersimpan.', 'error');
    }
  };
  const handleSaveLanding = (e: React.FormEvent) => {
    e.preventDefault();
    void runExclusive('save-landing', saveLanding);
  };

  const patchLanding = (patch: Partial<LandingContent>) =>
    setLandingData((prev) => (prev ? { ...prev, ...patch } : prev));

  const patchLandingList = (
    key: 'values' | 'cities' | 'programs',
    index: number,
    patch: Record<string, string>
  ) =>
    setLandingData((prev) => {
      if (!prev) return prev;
      const list = prev[key].map((item, i) => (i === index ? { ...item, ...patch } : item));
      return { ...prev, [key]: list } as LandingContent;
    });

  const addLandingListItem = (key: 'values' | 'cities' | 'programs') =>
    setLandingData((prev) => {
      if (!prev) return prev;
      const blank =
        key === 'values'
          ? { judul: '', isi: '' }
          : key === 'cities'
            ? { nama: '', jumlah: '' }
            : { judul: '', deskripsi: '', href: '' };
      return { ...prev, [key]: [...prev[key], blank] } as LandingContent;
    });

  const removeLandingListItem = (key: 'values' | 'cities' | 'programs', index: number) =>
    setLandingData((prev) => {
      if (!prev) return prev;
      return { ...prev, [key]: prev[key].filter((_, i) => i !== index) } as LandingContent;
    });


  // Handler: Keluar Sesi Admin (hanya berpindah halaman bila server mengonfirmasi)
  const handleLogout = () =>
    runExclusive('logout', async () => {
      try {
        const res = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'logout' }),
        });
        const data = await readJson(res);
        if (!res.ok || data?.success === false) {
          showToast(data?.error || 'Gagal keluar. Sesi Anda masih aktif, silakan coba lagi.', 'error');
          return;
        }
        router.refresh();
        router.replace('/masuk');
      } catch {
        showToast('Gagal keluar karena kendala jaringan. Sesi Anda masih aktif.', 'error');
      }
    });

  // Filter, urutkan, dan paginasi antrean pendaftar
  const filteredPendaftar = pendaftarList.filter((item) => {
    if (statusFilter !== 'semua' && item.status !== statusFilter) return false;
    if (wilayahFilter !== 'semua' && item.wilayah !== wilayahFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = item.namaLengkap.toLowerCase().includes(q);
      const matchProdi = item.prodi.toLowerCase().includes(q);
      const matchAngkatan = String(item.angkatan).includes(q);
      const matchWilayah = item.wilayah.toLowerCase().includes(q);
      const matchPekerjaan = item.pekerjaan?.toLowerCase().includes(q);
      return matchName || matchProdi || matchAngkatan || matchWilayah || matchPekerjaan;
    }
    return true;
  });
  const sortedPendaftar = [...filteredPendaftar].sort((a, b) => {
    if (sortOrder === 'nama') return a.namaLengkap.localeCompare(b.namaLengkap, 'id');
    const diff = (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0);
    return sortOrder === 'terlama' ? diff : -diff;
  });
  const totalPages = Math.max(1, Math.ceil(sortedPendaftar.length / PENDAFTAR_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedPendaftar = sortedPendaftar.slice(
    (currentPage - 1) * PENDAFTAR_PAGE_SIZE,
    currentPage * PENDAFTAR_PAGE_SIZE
  );

  const countMenunggu = pendaftarList.filter((p) => p.status === 'menunggu').length;
  const countDisetujui = pendaftarList.filter((p) => p.status === 'disetujui').length;
  const countDitolak = pendaftarList.filter((p) => p.status === 'ditolak').length;
  const activeAgendaCount = agendaList.filter((a) => isAgendaUpcoming(a.tanggalWIB, today)).length;
  const activeLokerCount = lokerList.filter((l) => l.status === 'Aktif').length;
  const pendaftarReady = pendaftarState === 'ready';
  const contentReady = contentState === 'ready';

  const openVerificationQueue = () => {
    setActiveTab('pendaftar');
    setStatusFilter('menunggu');
    setSortOrder('terlama');
    setPage(1);
  };
  const resetPendaftarFilters = () => {
    setStatusFilter('semua');
    setWilayahFilter('semua');
    setSearchQuery('');
    setPage(1);
  };

  // Filter loker
  const filteredLokers = lokerList.filter((item) => {
    if (lokerWilayahFilter !== 'semua' && item.wilayah !== lokerWilayahFilter) return false;
    if (lokerSearch.trim()) {
      const q = lokerSearch.toLowerCase();
      const matchPosisi = item.posisi.toLowerCase().includes(q);
      const matchPerusahaan = item.perusahaan.toLowerCase().includes(q);
      const matchIndustri = item.industri.toLowerCase().includes(q);
      const matchWilayah = item.wilayah.toLowerCase().includes(q);
      const matchAlumni = item.alumniRujukan?.toLowerCase().includes(q);
      return matchPosisi || matchPerusahaan || matchIndustri || matchWilayah || matchAlumni;
    }
    return true;
  });

  // Filter dokumentasi & berita
  const filteredBeritas = beritaList.filter((item) => {
    if (beritaKategoriFilter !== 'semua' && item.kategori !== beritaKategoriFilter) return false;
    if (beritaSearch.trim()) {
      const q = beritaSearch.toLowerCase();
      const matchJudul = item.judul.toLowerCase().includes(q);
      const matchRingkasan = item.ringkasan.toLowerCase().includes(q);
      const matchWilayah = item.wilayah?.toLowerCase().includes(q);
      return matchJudul || matchRingkasan || matchWilayah;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-[#0C2340] flex flex-col font-sans selection:bg-[#0C2340] selection:text-white">
      <Navbar />

      <main className="flex-grow max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-9 w-full space-y-5 sm:space-y-8">
        <section className="overflow-hidden rounded-xl sm:rounded-2xl bg-[#0C2340] text-white shadow-[0_18px_45px_-30px_rgba(12,35,64,0.8)]" aria-labelledby="admin-dashboard-title">
          <div className="relative px-5 py-5 sm:px-8 sm:py-8">
            <Image
              src="/images/ums-campus-silhouette.png"
              alt=""
              aria-hidden="true"
              width={2200}
              height={760}
              sizes="(max-width: 1280px) 100vw, 1280px"
              className="pointer-events-none absolute -bottom-24 right-[-15%] w-[780px] max-w-none opacity-[0.1] sm:right-[-5%] sm:opacity-[0.13]"
            />
            <div aria-hidden="true" className="absolute -right-20 -top-24 h-64 w-64 rounded-full border border-white/10 bg-white/[0.03]" />
            <div aria-hidden="true" className="absolute right-20 top-10 h-20 w-20 rounded-full border border-[#F59E0B]/25" />
            <div className="relative flex flex-col items-stretch gap-1.5 border-b border-white/15 pb-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-x-4 sm:gap-y-2 sm:pb-4 sm:text-sm">
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-slate-300">
                <Link href="/" className="inline-flex min-h-[44px] items-center font-medium transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Beranda
                </Link>
                <span aria-hidden="true" className="text-slate-500">/</span>
                <span className="font-semibold text-white">Pusat Kelola Data</span>
              </nav>
              <div className="flex items-center gap-1 border-t border-white/10 pt-1.5 sm:border-0 sm:pt-0 sm:gap-2">
                <a href="/api/pendaftaran?format=csv" download className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 font-semibold text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  <Download className="h-3.5 w-3.5" /> Unduh CSV
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isPending('logout')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 font-semibold text-rose-200 transition-colors hover:bg-rose-400/15 hover:text-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPending('logout') ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
                  {isPending('logout') ? 'Keluar...' : 'Keluar'}
                </button>
              </div>
            </div>

            <header className="relative grid gap-4 pt-5 sm:gap-6 sm:pt-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <div className="max-w-2xl">
                <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FCD34D] sm:mb-3 sm:text-[11px] sm:tracking-[0.14em]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Sekretariat &amp; Koordinasi Wilayah
                </div>
                <h1 id="admin-dashboard-title" className="text-[28px] font-extrabold leading-[1.1] tracking-tight sm:text-4xl">Pusat Data IKA UMS Jabodetabek</h1>
                <p className="mt-2.5 max-w-xl text-sm leading-[1.45] text-slate-300 sm:mt-3 sm:text-base sm:leading-6">
                  Pantau pekerjaan organisasi, tangani alumni baru, dan kelola layanan untuk seluruh jaringan Jabodetabek.
                </p>
                {isRefreshing && (
                  <span role="status" className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FCD34D]" /> Memperbarui data...
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:justify-end">
                <button
                  type="button"
                  onClick={() => setManualAlumniOpen(true)}
                  className="col-span-2 sm:col-span-1 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#0C2340] shadow-sm transition-colors hover:bg-slate-100 sm:text-sm cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  + Tambah Alumni
                </button>
                <button
                  type="button"
                  onClick={() => openAgendaCreate()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:px-4 sm:text-sm cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  + Jadwal Kopdar
                </button>
                <button
                  type="button"
                  onClick={() => openLokerCreate()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:px-4 sm:text-sm cursor-pointer"
                >
                  <Briefcase className="w-4 h-4" />
                  + Info Loker
                </button>
                <button
                  type="button"
                  onClick={() => openBeritaCreate()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/20 px-2.5 py-2 text-xs font-bold text-[#FCD34D] transition-colors hover:bg-amber-400/30 sm:px-4 sm:text-sm cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  + Dokumentasi / Berita
                </button>
              </div>
            </header>
          </div>
        </section>

        {/* Kartu Statistik Cepat - 5 Kolom Desktop (Bebas Gantung dengan lg:col-span-1 pada Card 1) */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-[1.45fr_repeat(4,minmax(0,1fr))]" aria-label="Ringkasan data">
          <div className="col-span-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5 lg:col-span-1 flex flex-col justify-between shadow-2xs hover:border-amber-300 transition-all">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  Prioritas hari ini
                </p>
                <p className="mt-1 text-sm text-amber-800">Alumni menunggu verifikasi</p>
              </div>
              <span className="grid h-9 min-w-9 place-items-center rounded-full bg-amber-500 px-2 text-sm font-extrabold text-white">
                {pendaftarReady ? countMenunggu : '–'}
              </span>
            </div>
            <button
              type="button"
              onClick={openVerificationQueue}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#0C2340] px-3 text-xs font-bold text-white transition-colors hover:bg-[#08182E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340] cursor-pointer"
            >
              Tinjau pendaftar
            </button>
          </div>

          <button
            type="button"
            onClick={() => { setActiveTab('pendaftar'); setStatusFilter('semua'); setPage(1); }}
            className="min-h-[132px] text-left rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 hover:border-[#0C2340]/30 hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340]"
          >
            <span className="block">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-sky-600" />
                Anggota
              </span>
              <span className="mt-2 block text-2xl font-extrabold text-[#0C2340]">{pendaftarReady ? pendaftarList.length : '–'}</span>
            </span>
            <span className="mt-1 block text-xs font-medium text-emerald-700">
              {pendaftarReady ? `${countDisetujui} terverifikasi` : 'Data belum dimuat'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('agenda')}
            className="min-h-[132px] text-left rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 hover:border-[#0C2340]/30 hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340]"
          >
            <span className="block">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                Kopdar aktif
              </span>
              <span className="mt-2 block text-2xl font-extrabold text-[#0C2340]">{contentReady ? activeAgendaCount : '–'}</span>
            </span>
            <span className="mt-1 block text-xs text-slate-500">
              {contentReady ? `mendatang, dari ${agendaList.length} agenda` : 'Data belum dimuat'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('loker')}
            className="min-h-[132px] text-left rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 hover:border-[#0C2340]/30 hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340]"
          >
            <span className="block">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-emerald-600" />
                Lowongan aktif
              </span>
              <span className="mt-2 block text-2xl font-extrabold text-emerald-700">{contentReady ? activeLokerCount : '–'}</span>
            </span>
            <span className="mt-1 block text-xs text-slate-500">
              {contentReady ? `terbuka, dari ${lokerList.length} lowongan` : 'Data belum dimuat'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pengurus')}
            className="min-h-[132px] text-left rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 hover:border-[#0C2340]/30 hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340]"
          >
            <span className="block">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                Cakupan
              </span>
              <span className="mt-2 block text-2xl font-extrabold text-[#0C2340]">{WILAYAH_JABODETABEK.length}</span>
            </span>
            <span className="mt-1 block text-xs text-slate-500">kota &amp; kabupaten</span>
          </button>
        </section>


        {/* Tab Navigasi Pengelolaan: dikelompokkan, dapat dioperasikan dengan keyboard (panah, Home, End) */}
        <AdminTabs
          label="Modul pengelolaan organisasi"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: 'pendaftar',
              group: 'Keanggotaan',
              label: 'Pendaftaran & Anggota',
              icon: <Users className="w-4 h-4" />,
              badge: pendaftarReady ? (
                <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-[#0C2340]">{pendaftarList.length}</span>
              ) : undefined,
            },
            {
              id: 'agenda',
              group: 'Kegiatan & Konten',
              label: 'Jadwal Kopdar & Agenda',
              icon: <Calendar className="w-4 h-4" />,
              badge: contentReady ? (
                <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-[#0C2340]">{agendaList.length}</span>
              ) : undefined,
            },
            {
              id: 'kalender' as AdminTabId,
              group: 'Kegiatan & Konten',
              label: 'Kalender 2027',
              icon: <Calendar className="w-4 h-4" />,
              badge: kalenderOrders.length > 0 ? (
                <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-900">{kalenderOrders.length}</span>
              ) : undefined,
            },
            {
              id: 'loker',
              group: 'Kegiatan & Konten',
              label: 'Info Lowongan Kerja',
              icon: <Briefcase className="w-4 h-4" />,
              badge: contentReady ? (
                <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 font-bold">{lokerList.length}</span>
              ) : undefined,
            },
            {
              id: 'berita',
              group: 'Kegiatan & Konten',
              label: 'Dokumentasi & Berita',
              icon: <Camera className="w-4 h-4" />,
              badge: contentReady ? (
                <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-900 font-bold">{beritaList.length}</span>
              ) : undefined,
            },
            {
              id: 'landing',
              group: 'Kegiatan & Konten',
              label: 'Konten Beranda',
              icon: <LayoutTemplate className="w-4 h-4" />,
            },
            {
              id: 'pengurus',
              group: 'Organisasi',
              label: 'Pengurus & 9 Korwil',
              icon: <ShieldCheck className="w-4 h-4" />,
            },
            {
              id: 'settings',
              group: 'Organisasi',
              label: 'Kontak & Komunitas',
              icon: <Settings className="w-4 h-4" />,
            },
          ]}
        />

        {contentConflict && (
          <div
            role="group"
            aria-label="Konflik perubahan konten"
            className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="font-medium">
              Konten diubah pengurus lain. Muat ulang konten terbaru sebelum menyimpan lagi; perubahan yang belum tersimpan di formulir akan hilang.
            </p>
            <button
              type="button"
              onClick={reloadContent}
              disabled={isPending('reload-content')}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0C2340] px-4 py-2 text-xs font-bold text-white hover:bg-[#08182E] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            >
              {isPending('reload-content') && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {isPending('reload-content') ? 'Memuat ulang...' : 'Muat ulang konten'}
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 1: PENDAFTARAN & ANGGOTA                                              */}
        {/* ========================================================================= */}
        {activeTab === 'pendaftar' && (
          <section id="admin-panel-pendaftar" role="tabpanel" aria-labelledby="admin-tab-pendaftar" className="space-y-6">
            {pendaftarState === 'loading' && <DataLoading label="Memuat data pendaftar..." />}
            {pendaftarState === 'error' && (
              <DataError
                title="Data pendaftar gagal dimuat"
                message={pendaftarError ?? NETWORK_LOAD_MESSAGE}
                onRetry={retryPendaftar}
              />
            )}
            {pendaftarReady && (
              <>
                {/* Header Modul & Filter */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg sm:text-xl font-bold text-[#0C2340] flex items-center gap-2">
                        <Users className="w-5 h-5 text-sky-600" />
                        <span>Data Pendaftar &amp; Keanggotaan Alumni</span>
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1">
                        {MANUAL_WHATSAPP_AUTH
                          ? 'Verifikasi pendaftar baru, perbarui status keanggotaan, dan buat tautan masuk sekali pakai untuk dikirim manual lewat WhatsApp.'
                          : 'Verifikasi pendaftar baru, perbarui status keanggotaan, kirim undangan email, dan kirim notifikasi aktivasi via WhatsApp.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setManualAlumniOpen(true)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0C2340] hover:bg-[#08182E] text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
                    >
                      <UserPlus className="w-4 h-4 text-amber-300" />
                      <span>+ Tambah Alumni Manual</span>
                    </button>
                  </div>

                  {/* Filter Bar & Search */}
                  <div className="flex flex-col lg:flex-row gap-3 pt-3 border-t border-slate-100 items-stretch lg:items-center">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        aria-label="Cari pendaftar"
                        placeholder="Cari nama alumni, prodi, angkatan, atau pekerjaan..."
                        value={searchQuery}
                        onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                        className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => { setSearchQuery(''); setPage(1); }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
                          aria-label="Bersihkan pencarian"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 w-full gap-2 lg:flex lg:w-auto lg:items-center lg:gap-2.5">
                      <select
                        aria-label="Filter status"
                        value={statusFilter}
                        onChange={(e) => { setStatusFilter(e.target.value as StatusFilter); setPage(1); }}
                        className="w-full min-w-0 min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden cursor-pointer font-medium"
                      >
                        <option value="semua">Semua Status ({pendaftarList.length})</option>
                        <option value="menunggu">Menunggu Verifikasi ({countMenunggu})</option>
                        <option value="disetujui">Disetujui ({countDisetujui})</option>
                        <option value="ditolak">Ditolak / Review Ulang ({countDitolak})</option>
                      </select>

                      <select
                        aria-label="Filter wilayah"
                        value={wilayahFilter}
                        onChange={(e) => { setWilayahFilter(e.target.value); setPage(1); }}
                        className="w-full min-w-0 min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden cursor-pointer font-medium"
                      >
                        <option value="semua">Semua Wilayah</option>
                        {WILAYAH_JABODETABEK.map((w) => (
                          <option key={w.id} value={w.nama}>
                            {w.nama}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Urutkan pendaftar"
                        value={sortOrder}
                        onChange={(e) => { setSortOrder(e.target.value as PendaftarSort); setPage(1); }}
                        className="w-full min-w-0 min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden cursor-pointer font-medium"
                      >
                        <option value="terbaru">Urutkan: Terbaru mendaftar</option>
                        <option value="terlama">Urutkan: Terlama mendaftar</option>
                        <option value="nama">Urutkan: Nama A–Z</option>
                      </select>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 font-medium" aria-live="polite">
                    Menampilkan <strong className="text-[#0C2340]">{filteredPendaftar.length}</strong> dari {pendaftarList.length} alumni
                    {statusFilter !== 'semua' ? ` dengan status ${statusFilter}` : ''}
                    {wilayahFilter !== 'semua' ? ` di wilayah ${wilayahFilter}` : ''}
                  </div>
                </div>

                {/* Daftar Pendaftar */}
                {pendaftarList.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 text-center space-y-3">
                    <Users className="w-9 h-9 sm:w-10 sm:h-10 text-[#475569]/60 mx-auto" />
                    <h3 className="text-base sm:text-lg font-bold text-[#0C2340]">Belum Ada Pendaftar</h3>
                    <p className="text-sm leading-5 text-[#475569] max-w-md mx-auto">
                      Data berhasil dimuat, namun belum ada alumni yang terdaftar. Anda dapat menambahkan alumni secara manual.
                    </p>
                    <button
                      type="button"
                      onClick={() => setManualAlumniOpen(true)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0C2340] text-white text-sm font-semibold hover:bg-[#08182E] transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      Tambah Alumni Pertama
                    </button>
                  </div>
                ) : filteredPendaftar.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 text-center space-y-3">
                    <Search className="w-9 h-9 sm:w-10 sm:h-10 text-[#475569]/60 mx-auto" />
                    <h3 className="text-base sm:text-lg font-bold text-[#0C2340]">Tidak Ada Pendaftar yang Cocok</h3>
                    <p className="text-sm leading-5 text-[#475569] max-w-md mx-auto">
                      Tidak ada alumni yang cocok dengan pencarian atau filter yang dipilih.
                    </p>
                    <button
                      type="button"
                      onClick={resetPendaftarFilters}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0C2340] text-sm font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      Reset filter
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pagedPendaftar.map((item) => {
                      const rowPending = isPending(`pendaftar:${item.id}`);
                      const registeredAt = formatRegistrationDate(item.createdAt);
                      return (
                        <div
                          key={item.id}
                          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs hover:border-[#0C2340]/30 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-2 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base sm:text-lg font-bold text-[#0C2340]">
                                {item.namaLengkap}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-[#0C2340]">
                                {item.prodi} &apos;{String(item.angkatan).slice(2)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  item.status === 'disetujui'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.status === 'menunggu'
                                    ? 'bg-amber-100 text-[#92400E]'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {item.status === 'disetujui'
                                  ? 'Terverifikasi'
                                  : item.status === 'menunggu'
                                  ? 'Menunggu'
                                  : 'Pemeriksaan Ulang'}
                              </span>
                              {item.status === 'disetujui' && !MANUAL_WHATSAPP_AUTH && (
                                <InvitationStatus status={item.inviteStatus} hasEmail={Boolean(item.email)} />
                              )}
                              {item.siapMentoring && (
                                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                                  Mentor
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#475569]">
                              <span className="inline-flex items-center gap-1 font-medium text-[#0C2340]">
                                <MapPin className="w-3.5 h-3.5 text-[#92400E]" />
                                {item.wilayah}
                              </span>
                              {item.pekerjaan && (
                                <span className="inline-flex items-center gap-1">
                                  <Briefcase className="w-3.5 h-3.5 text-[#475569]" />
                                  {item.pekerjaan} {item.perusahaan ? `di ${item.perusahaan}` : ''}
                                </span>
                              )}
                              <a
                                href={`https://wa.me/${item.whatsapp.replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-semibold"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                {item.whatsapp}
                              </a>
                              {item.email && (
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="w-3.5 h-3.5" />
                                  {item.email}
                                </span>
                              )}
                              {registeredAt && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  Mendaftar <time dateTime={item.createdAt}>{registeredAt}</time>
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Aksi: verifikasi dipisahkan dari aksi destruktif */}
                          <div className="flex flex-col gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-200 lg:flex-row lg:items-center">
                            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Verifikasi ${item.namaLengkap}`}>
                              {rowPending && (
                                <span role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Memproses...
                                </span>
                              )}
                              {!MANUAL_WHATSAPP_AUTH && (
                                <button
                                  type="button"
                                  onClick={() => openEmailDialog(item)}
                                  disabled={rowPending}
                                  aria-label={`Atur email login ${item.namaLengkap}`}
                                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#0C2340] text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                  Atur email login
                                </button>
                              )}
                              {MANUAL_WHATSAPP_AUTH && item.status === 'disetujui' && (
                                <button
                                  type="button"
                                  onClick={() => setManualLinkTarget({ id: item.id, nama: item.namaLengkap })}
                                  disabled={rowPending}
                                  aria-label={`Buat tautan masuk ${item.namaLengkap}`}
                                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 text-emerald-100" />
                                  Buat tautan masuk
                                </button>
                              )}
                              {item.status === 'disetujui' && !MANUAL_WHATSAPP_AUTH && (
                                <a
                                  href={`https://wa.me/${item.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                                    `Assalamu'alaikum Wr. Wb. / Salam hangat Mas/Mbak ${item.namaLengkap},\n\nPendaftaran keanggotaan IKA UMS Anda telah diverifikasi & DISETUJUI oleh pengurus! 🎉\n\nSilakan masuk ke portal Ruang Anggota di:\n${typeof window !== 'undefined' ? window.location.origin : ''}/masuk\n\n(Masuk menggunakan alamat email Anda${item.email ? `: ${item.email}` : ''}. Cek email undangan dari pengurus untuk mengatur akses akun).\n\nSelamat bergabung di jejaring alumni UMS Jabodetabek! Salam hangat, Pengurus IKA UMS.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 shadow-2xs"
                                  title="Kirim notifikasi penerimaan ke WhatsApp alumni"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 text-emerald-100" />
                                  <span>Kirim Info WA</span>
                                </a>
                              )}
                              {item.status === 'disetujui' && item.email && !MANUAL_WHATSAPP_AUTH && (
                                <button
                                  type="button"
                                  onClick={() => handleResendInvitation(item.id)}
                                  disabled={rowPending}
                                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[#0C2340]/40 bg-white hover:bg-slate-100 text-[#0C2340] text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                  {item.inviteStatus === 'sent' ? 'Kirim Ulang Undangan' : 'Kirim Undangan Email'}
                                </button>
                              )}
                              {item.status !== 'disetujui' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(item.id, 'disetujui')}
                                  disabled={rowPending}
                                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Setujui
                                </button>
                              )}
                              {item.status !== 'ditolak' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(item.id, 'ditolak')}
                                  disabled={rowPending}
                                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#0C2340] text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  Review Ulang
                                </button>
                              )}
                            </div>
                            <div className="lg:border-l lg:border-slate-200 lg:pl-3">
                              <button
                                type="button"
                                onClick={() => requestDeletePendaftar(item.id, item.namaLengkap)}
                                disabled={rowPending}
                                className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                                aria-label={`Hapus data ${item.namaLengkap}`}
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <AdminPagination
                  label="Paginasi antrean pendaftar"
                  page={currentPage}
                  pageSize={PENDAFTAR_PAGE_SIZE}
                  total={sortedPendaftar.length}
                  onPageChange={setPage}
                />
              </>
            )}
          </section>
        )}

        {activeTab !== 'pendaftar' && contentState === 'loading' && <DataLoading label="Memuat konten..." />}
        {activeTab !== 'pendaftar' && contentState === 'error' && (
          <DataError
            title="Konten gagal dimuat"
            message={contentError ?? NETWORK_LOAD_MESSAGE}
            onRetry={retryContent}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 2: JADWAL KOPDAR & AGENDA                                             */}
        {/* ========================================================================= */}
        {activeTab === 'agenda' && contentReady && (
          <section id="admin-panel-agenda" role="tabpanel" aria-labelledby="admin-tab-agenda" className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-[#0C2340] flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-amber-500" />
                    <span>Jadwal Kopdar &amp; Agenda Wilayah</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    Jadwal aktif langsung tampil di halaman publik Kegiatan (/kegiatan) dan Beranda.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAgendaCreate()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0C2340] hover:bg-[#08182E] text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 text-amber-300" />
                  <span>+ Tambah Jadwal Baru</span>
                </button>
              </div>

              <div className="text-xs text-slate-500 font-medium pt-2 border-t border-slate-100">
                Menampilkan <strong className="text-[#0C2340]">{agendaList.length}</strong> jadwal agenda &amp; kopdar wilayah
              </div>
            </div>

            {agendaList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
                <Calendar className="w-10 h-10 text-[#475569]/60 mx-auto" />
                <h3 className="text-lg font-bold text-[#0C2340]">Belum Ada Jadwal Kopdar</h3>
                <p className="text-sm text-[#475569] max-w-md mx-auto">
                  Buat jadwal kopdar pertama atau sesi mentoring alumni untuk wilayah Jabodetabek.
                </p>
                <button
                  type="button"
                  onClick={() => openAgendaCreate()}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#0C2340] text-white text-sm font-semibold hover:bg-[#08182E] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Buat Jadwal Sekarang
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {agendaList.map((agenda) => {
                  const list = rsvpParticipants[agenda.id] ?? [];
                  const count = list.length || agenda.terdaftarCount || 0;
                  return (
                    <div
                      key={agenda.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-2">
                        {agenda.gambar && (
                          <div className="rounded-lg overflow-hidden border border-slate-200 aspect-[16/9] bg-slate-100">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={agenda.gambar} alt={agenda.judul} className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-[#92400E]">
                              {agenda.jenis}
                            </span>
                            {agenda.status && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  agenda.status.includes('Tentative')
                                    ? 'bg-amber-100 text-amber-900'
                                    : agenda.status === 'Terjadwal'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {agenda.status}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[#475569] font-semibold">
                            {count} / {agenda.kapasitas} Minat
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-[#0C2340] leading-snug">
                          {agenda.judul}
                        </h3>
                        {agenda.deskripsi && (
                          <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">
                            {agenda.deskripsi}
                          </p>
                        )}
                        <div className="space-y-1.5 text-xs sm:text-sm text-[#475569] pt-1">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-[#92400E] shrink-0" />
                            <span>{agenda.tanggalWIB} {agenda.jamWIB ? `(${agenda.jamWIB})` : ''}</span>
                          </div>
                          <div className="flex items-start gap-2">
                            <MapPin className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
                            <span><strong>{agenda.wilayah}</strong> · {agenda.lokasi}</span>
                          </div>
                          {agenda.mapsUrl && (
                            <div>
                              <a
                                href={agenda.mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C2340] hover:underline"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-[#92400E]" />
                                Buka Google Maps
                              </a>
                            </div>
                          )}
                          {agenda.penanggungJawab && (
                            <div className="text-xs text-[#475569] pt-1">
                              PJ: <strong>{agenda.penanggungJawab}</strong>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRsvpDialogAgenda(agenda)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 text-[#0C2340] hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5" />
                            Peserta ({count})
                          </button>
                          <button
                            type="button"
                            onClick={() => copyAgendaWa(agenda)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg text-[#0C2340] hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Salin WA
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAgendaEdit(agenda)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-lg text-[#0C2340] hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Ubah
                          </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteAgenda(agenda)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-lg text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Jadwal
                      </button>
                        </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: INFO LOWONGAN KERJA & PELUANG ALUMNI                               */}
        {/* ========================================================================= */}
        {activeTab === 'loker' && contentReady && (
          <section id="admin-panel-loker" role="tabpanel" aria-labelledby="admin-tab-loker" className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-[#0C2340] flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-emerald-600" />
                    <span>Lowongan Kerja &amp; Peluang Bisnis</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    Kelola informasi karier alumni. Lowongan aktif langsung tampil di halaman publik (/peluang#loker).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openLokerCreate()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0C2340] hover:bg-[#08182E] text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 text-emerald-300" />
                  <span>+ Tambah Info Loker</span>
                </button>
              </div>

              {/* Filter Bar Loker */}
              <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-slate-100 items-stretch sm:items-center">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari lowongan berdasarkan posisi, perusahaan, atau rujukan..."
                    aria-label="Cari lowongan kerja" value={lokerSearch}
                    onChange={(e) => setLokerSearch(e.target.value)}
                    className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden"
                  />
                  {lokerSearch && (
                    <button
                      type="button"
                      onClick={() => setLokerSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
                      aria-label="Bersihkan pencarian loker"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Filter wilayah lowongan" value={lokerWilayahFilter}
                  onChange={(e) => setLokerWilayahFilter(e.target.value)}
                  className="min-h-[42px] px-3.5 py-2 text-xs sm:text-sm rounded-xl bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden cursor-pointer font-medium"
                >
                  <option value="semua">Semua Wilayah</option>
                  {WILAYAH_JABODETABEK.map((w) => (
                    <option key={w.id} value={w.nama}>
                      {w.nama}
                    </option>
                  ))}
                  <option value="Jabodetabek / Remote">Jabodetabek / Remote</option>
                </select>
              </div>

              <div className="text-xs text-slate-500 font-medium">
                Menampilkan <strong className="text-[#0C2340]">{filteredLokers.length}</strong> lowongan kerja
                {lokerWilayahFilter !== 'semua' ? ` di wilayah ${lokerWilayahFilter}` : ''}
              </div>
            </div>

            {/* List Lowongan */}
            {filteredLokers.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
                <Briefcase className="w-10 h-10 text-[#475569]/60 mx-auto" />
                <h3 className="text-lg font-bold text-[#0C2340]">Belum Ada Lowongan yang Cocok</h3>
                <p className="text-sm text-[#475569] max-w-md mx-auto">
                  Belum ada lowongan yang sesuai kriteria pencarian. Kamu dapat menambah info loker baru untuk alumni UMS.
                </p>
                <button
                  type="button"
                  onClick={() => openLokerCreate()}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0C2340] text-white text-sm font-semibold hover:bg-[#08182E] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#F59E0B]" />
                  <span>Terbitkan Loker Sekarang</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredLokers.map((loker) => (
                  <div
                    key={loker.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs hover:border-[#0C2340]/30 transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {loker.tipeKerja} • {loker.sistemKerja}
                        </span>
                        <span className="text-xs text-[#475569]">
                          {loker.wilayah}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-[#0C2340]">
                          {loker.posisi}
                        </h3>
                        <p className="text-sm font-semibold text-[#92400E]">
                          {loker.perusahaan}
                        </p>
                        <p className="text-xs text-[#475569] mt-0.5">
                          Bidang: {loker.industri}
                        </p>
                      </div>

                      {loker.alumniRujukan && (
                        <div className="text-xs bg-slate-100 p-2.5 rounded-lg text-[#0C2340]">
                          <span className="font-semibold">Rujukan Alumni:</span> {loker.alumniRujukan}
                        </div>
                      )}

                      <div className="text-xs text-[#475569] space-y-1">
                        <div>
                          <strong>Kontak Lamar:</strong> {loker.kontakLamar}
                        </div>
                        {loker.gajiPerkiraan && (
                          <div>
                            <strong>Kompensasi:</strong> {loker.gajiPerkiraan}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                      <Link
                        href="/peluang#loker"
                        target="_blank"
                        className="text-xs text-[#0C2340] hover:underline font-semibold"
                      >
                        Lihat di Halaman Publik →
                      </Link>
                      <button
                        type="button"
                        onClick={() => openLokerEdit(loker)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-lg text-[#0C2340] hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Ubah Loker
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteLoker(loker)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-lg text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Loker
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ========================================================================= */}
        {/* TAB: DOKUMENTASI & BERITA KEGIATAN                                         */}
        {/* ========================================================================= */}
        {activeTab === 'berita' && contentReady && (
          <section id="admin-panel-berita" role="tabpanel" aria-labelledby="admin-tab-berita" className="space-y-6">
            {/* Header Modul & Filter */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-[#0C2340] flex items-center gap-2">
                    <Camera className="w-5 h-5 text-amber-500" />
                    <span>Dokumentasi &amp; Berita Kegiatan</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    Kelola foto, liputan, dan rilis berita kegiatan alumni untuk ditampilkan di Beranda dan halaman Cerita.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openBeritaCreate()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0C2340] hover:bg-[#08182E] text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 text-amber-300" />
                  <span>+ Unggah Dokumentasi / Berita</span>
                </button>
              </div>

              {/* Filter & Pencarian */}
              <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-slate-100 items-stretch sm:items-center">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Cari dokumentasi atau berita" value={beritaSearch}
                    onChange={(e) => setBeritaSearch(e.target.value)}
                    placeholder="Cari judul, ringkasan, atau wilayah..."
                    className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm rounded-xl border border-slate-300 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden"
                  />
                  {beritaSearch && (
                    <button
                      type="button"
                      onClick={() => setBeritaSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
                      aria-label="Bersihkan pencarian berita"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Filter kategori berita" value={beritaKategoriFilter}
                  onChange={(e) => setBeritaKategoriFilter(e.target.value)}
                  className="min-h-[42px] px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/15 focus:outline-hidden bg-white text-slate-800 font-medium cursor-pointer"
                >
                  <option value="semua">Semua Kategori</option>
                  <option value="Kopdar & Temu Alumni">Kopdar &amp; Temu Alumni</option>
                  <option value="Sosial & Pengabdian">Sosial &amp; Pengabdian</option>
                  <option value="Karier & Bisnis">Karier &amp; Bisnis</option>
                  <option value="Info Organisasi">Info Organisasi</option>
                  <option value="Prestasi Alumni">Prestasi Alumni</option>
                </select>
              </div>

              <div className="text-xs text-slate-500 font-medium">
                Menampilkan <strong className="text-[#0C2340]">{filteredBeritas.length}</strong> dokumentasi &amp; liputan berita
                {beritaKategoriFilter !== 'semua' ? ` kategori ${beritaKategoriFilter}` : ''}
              </div>
            </div>

            {/* List Berita / Dokumentasi */}
            {filteredBeritas.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
                <Camera className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-lg font-bold text-[#0C2340]">Belum Ada Dokumentasi Kegiatan</h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Unggah liputan kopdar perdana, foto bersama, dan kabar terbaru alumni agar tampil di web publik.
                </p>
                <button
                  type="button"
                  onClick={() => openBeritaCreate()}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#0C2340] text-white text-sm font-semibold hover:bg-[#08182E] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Unggah Sekarang
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredBeritas.map((berita) => (
                  <div
                    key={berita.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs flex flex-col justify-between"
                  >
                    <div>
                      {/* Image Thumbnail */}
                      <div className="relative aspect-[16/9] w-full bg-slate-100 overflow-hidden">
                        {berita.fotoUrl ? (
                          <Image
                            src={berita.fotoUrl}
                            alt={berita.judul}
                            fill
                            sizes="(max-width: 768px) 100vw, 50vw"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400 gap-2">
                            <ImageIcon className="w-8 h-8" />
                            <span className="text-xs">Belum ada foto</span>
                          </div>
                        )}
                        <div className="absolute top-3 left-3 flex items-center gap-2">
                          <span className="rounded-md bg-white/95 backdrop-blur-xs px-2.5 py-1 text-xs font-bold text-[#0C2340] shadow-2xs">
                            {berita.kategori}
                          </span>
                          {berita.wilayah && (
                            <span className="rounded-md bg-[#0C2340]/90 backdrop-blur-xs px-2.5 py-1 text-xs font-semibold text-white shadow-2xs">
                              {berita.wilayah}
                            </span>
                          )}
                        </div>
                        <div className="absolute top-3 right-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold shadow-2xs ${
                              berita.published
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-slate-200 text-slate-700 border border-slate-300'
                            }`}
                          >
                            {berita.published ? '✓ Tayang' : 'Draft'}
                          </span>
                        </div>
                      </div>

                      {/* Content Body */}
                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Calendar className="w-3.5 h-3.5 text-amber-600" />
                          <span>{berita.tanggal}</span>
                          {berita.penulis && (
                            <>
                              <span>•</span>
                              <span>{berita.penulis}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-[#0C2340] leading-snug">
                          {berita.judul}
                        </h3>
                        <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                          {berita.ringkasan}
                        </p>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <Link
                          href="/cerita"
                          target="_blank"
                          className="inline-flex items-center gap-1 font-semibold text-[#0C2340] hover:text-amber-600"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Halaman Cerita</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleTogglePublishBerita(berita)}
                          disabled={isPending(`berita:${berita.id}`)}
                          className={`inline-flex items-center gap-1 font-semibold px-2 py-1 rounded transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                            berita.published
                              ? 'text-amber-700 hover:bg-amber-100'
                              : 'text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {berita.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{berita.published ? 'Set Draft' : 'Tayangkan'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openBeritaEdit(berita)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-white hover:shadow-2xs font-semibold transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#0C2340]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteBerita(berita)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: PENGURUS & 9 KORWIL                                                */}
        {/* ========================================================================= */}
        {activeTab === 'pengurus' && contentReady && pengurusData && (
          <form id="admin-panel-pengurus" role="tabpanel" aria-labelledby="admin-tab-pengurus" onSubmit={handleSavePengurus} className="space-y-8">
            {/* 1. Pengurus Harian */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">1. Pengurus Harian Wilayah</h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Tampil pada halaman Pengurus &amp; Kontak (/kepengurusan).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="admin-field-1" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Dewan Pembina &amp; Penasihat
                  </label>
                  <input id="admin-field-1"
                    type="text"
                    value={pengurusData.dewanPembina}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, dewanPembina: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: Nama Tokoh Senior Alumni UMS"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-2" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Ketua Wilayah Jabodetabek
                  </label>
                  <input id="admin-field-2"
                    type="text"
                    value={pengurusData.ketuaWilayah}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, ketuaWilayah: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: Nama Ketua Pengurus & Angkatan"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-3" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Wakil Ketua Wilayah
                  </label>
                  <input id="admin-field-3"
                    type="text"
                    value={pengurusData.wakilKetua}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, wakilKetua: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: Nama Wakil Ketua & Angkatan"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-4" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Sekretaris Wilayah
                  </label>
                  <input id="admin-field-4"
                    type="text"
                    value={pengurusData.sekretaris}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, sekretaris: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: Nama Sekretaris & Angkatan"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="admin-field-5" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Bendahara Wilayah
                  </label>
                  <input id="admin-field-5"
                    type="text"
                    value={pengurusData.bendahara}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, bendahara: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: Nama Bendahara & Angkatan"
                  />
                </div>
              </div>
            </div>

            {/* 2. Koordinator Bidang Kerja */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">2. Koordinator 4 Bidang Kerja</h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Koordinator penggerak program karier, usaha, kopdar, dan humas.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="admin-field-6" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Bidang Karier &amp; Mentoring
                  </label>
                  <input id="admin-field-6"
                    type="text"
                    value={pengurusData.bidangKarier}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, bidangKarier: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-7" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Bidang Wirausaha &amp; Kemitraan
                  </label>
                  <input id="admin-field-7"
                    type="text"
                    value={pengurusData.bidangUsaha}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, bidangUsaha: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-8" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Bidang Kopdar &amp; Kegiatan Sosial
                  </label>
                  <input id="admin-field-8"
                    type="text"
                    value={pengurusData.bidangKopdar}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, bidangKopdar: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-9" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Bidang Humas &amp; Informasi
                  </label>
                  <input id="admin-field-9"
                    type="text"
                    value={pengurusData.bidangHumas}
                    onChange={(e) =>
                      setPengurusData({ ...pengurusData, bidangHumas: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                  />
                </div>
              </div>
            </div>

            {/* 3. Koordinator 9 Wilayah Jabodetabek */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">3. Koordinator 9 Wilayah (Korwil)</h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Lengkapi nama koordinator, kontak WhatsApp, dan titik kumpul per kota/kabupaten.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {WILAYAH_JABODETABEK.map((wil) => {
                  const current = pengurusData.korwil[wil.nama] || {
                    nama: '',
                    whatsapp: '',
                    titikKumpul: '',
                  };
                  return (
                    <div
                      key={wil.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3"
                    >
                      <span className="text-sm font-bold text-[#0C2340] block border-b border-slate-200 pb-1.5">
                        {wil.nama}
                      </span>
                      <div>
                        <label htmlFor="admin-field-10" className="block text-xs text-[#475569] mb-1">Nama Koordinator</label>
                        <input id="admin-field-10"
                          type="text"
                          value={current.nama}
                          onChange={(e) => {
                            const updated = {
                              ...pengurusData.korwil,
                              [wil.nama]: { ...current, nama: e.target.value },
                            };
                            setPengurusData({ ...pengurusData, korwil: updated });
                          }}
                          placeholder="Nama & Angkatan"
                          className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-field-11" className="block text-xs text-[#475569] mb-1">Kontak WhatsApp</label>
                        <input id="admin-field-11"
                          type="text"
                          value={current.whatsapp}
                          onChange={(e) => {
                            const updated = {
                              ...pengurusData.korwil,
                              [wil.nama]: { ...current, whatsapp: e.target.value },
                            };
                            setPengurusData({ ...pengurusData, korwil: updated });
                          }}
                          placeholder="081234567890"
                          className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-field-12" className="block text-xs text-[#475569] mb-1">Rencana Titik Kumpul</label>
                        <input id="admin-field-12"
                          type="text"
                          value={current.titikKumpul}
                          onChange={(e) => {
                            const updated = {
                              ...pengurusData.korwil,
                              [wil.nama]: { ...current, titikKumpul: e.target.value },
                            };
                            setPengurusData({ ...pengurusData, korwil: updated });
                          }}
                          placeholder="Contoh: Tebet / BSD"
                          className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isPending('save-pengurus')}
                className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-base font-semibold transition-colors cursor-pointer shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="w-5 h-5" />
                Simpan Seluruh Data Pengurus
              </button>
            </div>
          </form>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: KONTAK & PENGATURAN KOMUNITAS                                      */}
        {/* ========================================================================= */}
        {activeTab === 'landing' && contentReady && landingData && (
          <form id="admin-panel-landing" role="tabpanel" aria-labelledby="admin-tab-landing" onSubmit={handleSaveLanding} className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">Hero Beranda</h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Teks utama yang pertama kali dibaca pengunjung. Perubahan langsung tampil di
                  halaman utama.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="admin-field-13" className={adminLabelClass}>Label Kecil di Atas Judul</label>
                  <input id="admin-field-13"
                    type="text"
                    value={landingData.heroEyebrow}
                    onChange={(e) => patchLanding({ heroEyebrow: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-14" className={adminLabelClass}>Judul Utama</label>
                  <input id="admin-field-14"
                    type="text"
                    value={landingData.heroTitle}
                    onChange={(e) => patchLanding({ heroTitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-15" className={adminLabelClass}>Kata Penekanan (warna emas)</label>
                  <input id="admin-field-15"
                    type="text"
                    value={landingData.heroHighlight}
                    onChange={(e) => patchLanding({ heroHighlight: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-16" className={adminLabelClass}>Tombol Utama</label>
                  <input id="admin-field-16"
                    type="text"
                    value={landingData.heroPrimaryCta}
                    onChange={(e) => patchLanding({ heroPrimaryCta: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-17" className={adminLabelClass}>Tombol Sekunder</label>
                  <input id="admin-field-17"
                    type="text"
                    value={landingData.heroSecondaryCta}
                    onChange={(e) => patchLanding({ heroSecondaryCta: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-18" className={adminLabelClass}>Judul Kartu Foto</label>
                  <input id="admin-field-18"
                    type="text"
                    value={landingData.heroBadgeTitle}
                    onChange={(e) => patchLanding({ heroBadgeTitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-19" className={adminLabelClass}>Subjudul Kartu Foto</label>
                  <input id="admin-field-19"
                    type="text"
                    value={landingData.heroBadgeSubtitle}
                    onChange={(e) => patchLanding({ heroBadgeSubtitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="admin-field-20" className={adminLabelClass}>Deskripsi Pembuka</label>
                  <textarea id="admin-field-20"
                    rows={3}
                    value={landingData.heroSubtitle}
                    onChange={(e) => patchLanding({ heroSubtitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4 shadow-xs">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">Tiga Nilai Utama</h2>
                  <p className="text-xs sm:text-sm text-[#475569]">
                    Kartu ringkas di bawah hero.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addLandingListItem('values')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-semibold text-[#0C2340] hover:bg-slate-50"
                >
                  <Plus className="w-4 h-4" />
                  Tambah
                </button>
              </div>

              <div className="space-y-3">
                {landingData.values.map((item, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_1.6fr_auto] gap-3 items-start rounded-xl border border-slate-200 p-3"
                  >
                    <input
                      type="text"
                      value={item.judul}
                      onChange={(e) => patchLandingList('values', index, { judul: e.target.value })}
                      placeholder="Judul kartu"
                      className={adminFieldClass}
                    />
                    <input
                      type="text"
                      value={item.isi}
                      onChange={(e) => patchLandingList('values', index, { isi: e.target.value })}
                      placeholder="Satu kalimat penjelasan"
                      className={adminFieldClass}
                    />
                    <button
                      type="button"
                      onClick={() => removeLandingListItem('values', index)}
                      className="inline-flex items-center justify-center min-h-[42px] w-11 rounded-lg text-red-600 hover:bg-red-50"
                      aria-label={`Hapus nilai ${index + 1}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">Sebaran Wilayah</h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Isi jumlah alumni hanya bila angkanya nyata. Kosongkan bila belum ada data.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="admin-field-21" className={adminLabelClass}>Judul Bagian</label>
                  <input id="admin-field-21"
                    type="text"
                    value={landingData.sebaranTitle}
                    onChange={(e) => patchLanding({ sebaranTitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-22" className={adminLabelClass}>Label Tombol</label>
                  <input id="admin-field-22"
                    type="text"
                    value={landingData.sebaranCta}
                    onChange={(e) => patchLanding({ sebaranCta: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="admin-field-23" className={adminLabelClass}>Deskripsi</label>
                  <textarea id="admin-field-23"
                    rows={3}
                    value={landingData.sebaranDescription}
                    onChange={(e) => patchLanding({ sebaranDescription: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase text-[#0C2340]">Daftar Wilayah</p>
                <button
                  type="button"
                  onClick={() => addLandingListItem('cities')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-semibold text-[#0C2340] hover:bg-slate-50"
                >
                  <Plus className="w-4 h-4" />
                  Tambah wilayah
                </button>
              </div>

              <div className="space-y-3">
                {landingData.cities.map((kota, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr_auto] gap-3 items-start rounded-xl border border-slate-200 p-3"
                  >
                    <input
                      type="text"
                      value={kota.nama}
                      onChange={(e) => patchLandingList('cities', index, { nama: e.target.value })}
                      placeholder="Nama wilayah"
                      className={adminFieldClass}
                    />
                    <input
                      type="text"
                      value={kota.jumlah}
                      onChange={(e) => patchLandingList('cities', index, { jumlah: e.target.value })}
                      placeholder="Jumlah alumni (opsional)"
                      className={adminFieldClass}
                    />
                    <button
                      type="button"
                      onClick={() => removeLandingListItem('cities', index)}
                      className="inline-flex items-center justify-center min-h-[42px] w-11 rounded-lg text-red-600 hover:bg-red-50"
                      aria-label={`Hapus wilayah ${kota.nama || index + 1}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">Program Alumni</h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Kartu program di beranda. Kartu pertama tampil dengan latar navy.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="admin-field-24" className={adminLabelClass}>Label Kecil</label>
                  <input id="admin-field-24"
                    type="text"
                    value={landingData.programEyebrow}
                    onChange={(e) => patchLanding({ programEyebrow: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-25" className={adminLabelClass}>Judul Bagian</label>
                  <input id="admin-field-25"
                    type="text"
                    value={landingData.programTitle}
                    onChange={(e) => patchLanding({ programTitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="admin-field-26" className={adminLabelClass}>Deskripsi</label>
                  <textarea id="admin-field-26"
                    rows={2}
                    value={landingData.programDescription}
                    onChange={(e) => patchLanding({ programDescription: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase text-[#0C2340]">Daftar Program</p>
                <button
                  type="button"
                  onClick={() => addLandingListItem('programs')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-semibold text-[#0C2340] hover:bg-slate-50"
                >
                  <Plus className="w-4 h-4" />
                  Tambah program
                </button>
              </div>

              <div className="space-y-3">
                {landingData.programs.map((program, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_1fr_auto] gap-3 items-start rounded-xl border border-slate-200 p-3"
                  >
                    <input
                      type="text"
                      value={program.judul}
                      onChange={(e) =>
                        patchLandingList('programs', index, { judul: e.target.value })
                      }
                      placeholder="Judul program"
                      className={adminFieldClass}
                    />
                    <input
                      type="text"
                      value={program.deskripsi}
                      onChange={(e) =>
                        patchLandingList('programs', index, { deskripsi: e.target.value })
                      }
                      placeholder="Deskripsi singkat"
                      className={adminFieldClass}
                    />
                    <input
                      type="text"
                      value={program.href}
                      onChange={(e) =>
                        patchLandingList('programs', index, { href: e.target.value })
                      }
                      placeholder="/peluang#mentoring"
                      className={adminFieldClass}
                    />
                    <button
                      type="button"
                      onClick={() => removeLandingListItem('programs', index)}
                      className="inline-flex items-center justify-center min-h-[42px] w-11 rounded-lg text-red-600 hover:bg-red-50"
                      aria-label={`Hapus program ${program.judul || index + 1}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">Banner Kopdar &amp; Judul Cerita</h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Kartu ajakan kopdar. Daftar cerita diambil otomatis dari agenda kegiatan yang
                  aktif.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="admin-field-27" className={adminLabelClass}>Label Kecil</label>
                  <input id="admin-field-27"
                    type="text"
                    value={landingData.kopdarEyebrow}
                    onChange={(e) => patchLanding({ kopdarEyebrow: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-28" className={adminLabelClass}>Judul Banner</label>
                  <input id="admin-field-28"
                    type="text"
                    value={landingData.kopdarTitle}
                    onChange={(e) => patchLanding({ kopdarTitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-29" className={adminLabelClass}>Label Tombol</label>
                  <input id="admin-field-29"
                    type="text"
                    value={landingData.kopdarCta}
                    onChange={(e) => patchLanding({ kopdarCta: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="admin-field-30" className={adminLabelClass}>Judul Bagian Cerita</label>
                  <input id="admin-field-30"
                    type="text"
                    value={landingData.ceritaTitle}
                    onChange={(e) => patchLanding({ ceritaTitle: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="admin-field-31" className={adminLabelClass}>Deskripsi Banner</label>
                  <textarea id="admin-field-31"
                    rows={3}
                    value={landingData.kopdarDescription}
                    onChange={(e) => patchLanding({ kopdarDescription: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isPending('save-landing')}
                className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-base font-semibold transition-colors cursor-pointer shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="w-5 h-5" />
                Simpan Konten Beranda
              </button>
            </div>
          </form>
        )}

        {activeTab === 'settings' && contentReady && settingsData && (
          <form id="admin-panel-settings" role="tabpanel" aria-labelledby="admin-tab-settings" onSubmit={handleSaveSettings} className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
              <div className="space-y-1 border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-bold text-[#0C2340]">
                  Informasi Resmi &amp; Kontak Sekretariat
                </h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Data ini ditampilkan pada Beranda, Footer, dan halaman Kebijakan Privasi.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="admin-field-32" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Nomor WhatsApp Resmi Sekretariat
                  </label>
                  <input id="admin-field-32"
                    type="text"
                    value={settingsData.contactWhatsapp}
                    onChange={(e) =>
                      setSettingsData({ ...settingsData, contactWhatsapp: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: +62 812-xxxx-xxxx"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-33" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Alamat Email Resmi Sekretariat
                  </label>
                  <input id="admin-field-33"
                    type="email"
                    value={settingsData.contactEmail}
                    onChange={(e) =>
                      setSettingsData({ ...settingsData, contactEmail: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="sekretariat@ikaums-jabodetabek.org"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-34" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Jadwal Kopdar Pertama Wilayah
                  </label>
                  <input id="admin-field-34"
                    type="text"
                    value={settingsData.firstKopdarDate}
                    onChange={(e) =>
                      setSettingsData({ ...settingsData, firstKopdarDate: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: Sabtu, 28 November 2026"
                  />
                </div>

                <div>
                  <label htmlFor="admin-field-35" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Lokasi Kopdar Pertama Wilayah
                  </label>
                  <input id="admin-field-35"
                    type="text"
                    value={settingsData.firstKopdarLocation}
                    onChange={(e) =>
                      setSettingsData({ ...settingsData, firstKopdarLocation: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Contoh: Gedung Pertemuan Cilandak, Jakarta Selatan"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="admin-field-36" className="block text-xs font-bold text-[#0C2340] mb-1.5 uppercase">
                    Status Hubungan dengan PP IKA UMS Pusat
                  </label>
                  <input id="admin-field-36"
                    type="text"
                    value={settingsData.ppIkaUmsStatus}
                    onChange={(e) =>
                      setSettingsData({ ...settingsData, ppIkaUmsStatus: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-slate-900 focus:border-[#0C2340] focus:ring-2 focus:ring-[#0C2340]/10"
                    placeholder="Dalam koordinasi dengan PP IKA UMS Pusat"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-200">
                <button
                  type="submit"
                  disabled={isPending('save-settings')}
                  className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-base font-semibold transition-colors cursor-pointer shadow-md disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Save className="w-5 h-5" />
                  Simpan Pengaturan Organisasi
                </button>
              </div>
            </div>
          </form>
        )}

        {(activeTab as string) === 'kalender' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0C2340]">Pengaturan Pemesanan Kalender 2027</h2>
                  <p className="text-xs text-[#475569]">Atur harga per eksemplar, info ongkir, dan nomor rekening resmi yang tampil di halaman /kalender.</p>
                </div>
                <a
                  href="/kalender"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0C2340] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka Halaman /kalender
                </a>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={adminLabelClass}>Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={kalenderSettings.harga_satuan}
                    onChange={(e) => setKalenderSettings({ ...kalenderSettings, harga_satuan: Number(e.target.value) || 0 })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label className={adminLabelClass}>Nama Bank</label>
                  <input
                    type="text"
                    value={kalenderSettings.bank_nama}
                    onChange={(e) => setKalenderSettings({ ...kalenderSettings, bank_nama: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label className={adminLabelClass}>No. Rekening</label>
                  <input
                    type="text"
                    value={kalenderSettings.bank_rekening}
                    onChange={(e) => setKalenderSettings({ ...kalenderSettings, bank_rekening: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={adminLabelClass}>Atas Nama Rekening</label>
                  <input
                    type="text"
                    value={kalenderSettings.bank_atas_nama}
                    onChange={(e) => setKalenderSettings({ ...kalenderSettings, bank_atas_nama: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
                <div>
                  <label className={adminLabelClass}>Info Ongkir / Pengiriman</label>
                  <input
                    type="text"
                    value={kalenderSettings.info_ongkir}
                    onChange={(e) => setKalenderSettings({ ...kalenderSettings, info_ongkir: e.target.value })}
                    className={adminFieldClass}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/kalender', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ type: 'settings', ...kalenderSettings }),
                    });
                    const d = await res.json().catch(() => ({}));
                    if (res.ok) showToast('Pengaturan kalender disimpan.');
                    else showToast(d.error || 'Gagal menyimpan pengaturan.', 'error');
                  }}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#0C2340] text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Simpan Pengaturan Kalender
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-[#0C2340]">Daftar Pesanan Kalender ({kalenderOrders.length})</h3>
                <button
                  type="button"
                  disabled={kalenderOrders.length === 0}
                  onClick={() => {
                    const header = ['Nama', 'Angkatan', 'Prodi', 'Wilayah', 'WhatsApp', 'Jumlah', 'Tipe Alamat', 'Alamat Lengkap', 'Total', 'Status'];
                    const rows = kalenderOrders.map((o) =>
                      [o.nama_lengkap, o.angkatan, o.prodi, o.wilayah, o.whatsapp, o.jumlah, o.tipe_alamat, o.alamat_lengkap, o.total_nominal, o.status]
                        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
                        .join(',')
                    );
                    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'pesanan-kalender-2027.csv';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0C2340] hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor CSV Alamat
                </button>
              </div>
              {kalenderOrders.length === 0 ? (
                <p className="text-sm text-[#475569] py-4">Belum ada pesanan kalender masuk.</p>
              ) : (
                <div className="space-y-3">
                  {kalenderOrders.map((o) => (
                    <div key={o.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="font-bold text-sm text-[#0C2340]">
                          {o.nama_lengkap} ({o.angkatan}) · {o.jumlah} eks · Rp {o.total_nominal.toLocaleString('id-ID')}
                        </p>
                        <p className="text-[#475569]">{o.prodi} · {o.wilayah} · WA: {o.whatsapp}</p>
                        <p className="text-[#0C2340]">
                          <strong>{o.tipe_alamat}:</strong> {o.alamat_lengkap}
                        </p>
                        {o.bukti_url && (
                          <a href={o.bukti_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#0C2340] font-semibold underline">
                            Lihat Bukti Transfer
                          </a>
                        )}
                      </div>
                      <select
                        value={o.status}
                        onChange={async (e) => {
                          const nextStatus = e.target.value;
                          const res = await fetch('/api/kalender', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ type: 'order_status', id: o.id, status: nextStatus }),
                          });
                          if (res.ok) {
                            setKalenderOrders((prev) => prev.map((item) => (item.id === o.id ? { ...item, status: nextStatus } : item)));
                            showToast('Status pesanan diperbarui.');
                          }
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0C2340]"
                      >
                        <option value="menunggu_bayar">Menunggu Bayar</option>
                        <option value="lunas">Lunas</option>
                        <option value="diproses">Diproses</option>
                        <option value="dikirim">Dikirim</option>
                        <option value="dibatalkan">Dibatalkan</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
              <h3 className="text-base font-bold text-[#0C2340]">Daftar Sponsor Kalender ({kalenderSponsors.length})</h3>
              {kalenderSponsors.length === 0 ? (
                <p className="text-sm text-[#475569]">Belum ada sponsor.</p>
              ) : (
                <div className="space-y-3">
                  {kalenderSponsors.map((s) => (
                    <div key={s.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="font-bold text-sm text-[#0C2340]">
                          {s.nama_sponsor} · {s.posisi_slot}
                        </p>
                        <p className="text-[#475569]">
                          PIC: {s.nama_pic} {s.angkatan ? `(${s.angkatan})` : ''} · WA: {s.whatsapp}
                        </p>
                        {s.catatan && <p className="text-slate-600">{s.catatan}</p>}
                        {s.logo_url && (
                          <a href={s.logo_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#0C2340] font-semibold underline">
                            Lihat / Unduh Logo Sponsor
                          </a>
                        )}
                      </div>
                      <select
                        value={s.status}
                        onChange={async (e) => {
                          const nextStatus = e.target.value;
                          const res = await fetch('/api/kalender', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ type: 'sponsor_status', id: s.id, status: nextStatus }),
                          });
                          if (res.ok) {
                            setKalenderSponsors((prev) => prev.map((item) => (item.id === s.id ? { ...item, status: nextStatus } : item)));
                            showToast('Status sponsor diperbarui.');
                          }
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0C2340]"
                      >
                        <option value="menunggu">Menunggu</option>
                        <option value="disetujui">Disetujui</option>
                        <option value="dibatalkan">Dibatalkan</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* ========================================================================= */}
      {/* MODAL 1: TAMBAH ALUMNI MANUAL                                             */}
      {/* ========================================================================= */}
      <Dialog open={manualAlumniOpen} onOpenChange={dialogChange(setManualAlumniOpen)}>
        <DialogContent className="max-w-lg bg-white border border-slate-200 shadow-xl p-6 sm:p-8 rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="space-y-1.5 border-b border-slate-200 pb-3">
            <DialogTitle className="text-xl font-bold text-[#0C2340]">
              Tambah Data Alumni Manual
            </DialogTitle>
            <DialogDescription className="text-xs text-[#475569]">
              Gunakan untuk memasukkan alumni yang mendaftar secara offline, via WhatsApp, atau pendataan langsung.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveManualAlumni} className="space-y-4 pt-2">
            <FormAlert message={modalError} />
            <div>
              <label htmlFor="dlg-manual-37" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Nama Lengkap (beserta gelar jika ada) *
              </label>
              <input id="dlg-manual-37"
                type="text"
                required
                value={newAlumni.namaLengkap}
                onChange={(e) => setNewAlumni({ ...newAlumni, namaLengkap: e.target.value })}
                placeholder="Contoh: Ir. Budi Santoso, M.T."
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dlg-manual-38" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Angkatan *</label>
                <select id="dlg-manual-38"
                  value={newAlumni.angkatan}
                  onChange={(e) => setNewAlumni({ ...newAlumni, angkatan: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  {ANGKATAN_OPTIONS.map((th) => (
                    <option key={th} value={th}>
                      {th}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="dlg-manual-39" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Wilayah Domisili *</label>
                <select id="dlg-manual-39"
                  value={newAlumni.wilayah}
                  onChange={(e) => setNewAlumni({ ...newAlumni, wilayah: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  {WILAYAH_JABODETABEK.map((w) => (
                    <option key={w.id} value={w.nama}>
                      {w.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="dlg-manual-40" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Program Studi UMS *</label>
              <select id="dlg-manual-40"
                value={newAlumni.prodi}
                onChange={(e) => setNewAlumni({ ...newAlumni, prodi: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              >
                {FAKULTAS_PRODI_UMS.flatMap((f) => f.prodi).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dlg-manual-41" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">No. WhatsApp *</label>
                <input id="dlg-manual-41"
                  type="tel"
                  required
                  placeholder="081234567890"
                  value={newAlumni.whatsapp}
                  onChange={(e) => setNewAlumni({ ...newAlumni, whatsapp: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>

              <div>
                <label htmlFor="dlg-manual-42" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Email (Opsional)</label>
                <input id="dlg-manual-42"
                  type="email"
                  placeholder="nama@email.com"
                  value={newAlumni.email}
                  onChange={(e) => setNewAlumni({ ...newAlumni, email: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dlg-manual-43" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Pekerjaan</label>
                <input id="dlg-manual-43"
                  type="text"
                  placeholder="Software Engineer"
                  value={newAlumni.pekerjaan}
                  onChange={(e) => setNewAlumni({ ...newAlumni, pekerjaan: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
              <div>
                <label htmlFor="dlg-manual-44" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Perusahaan / Usaha</label>
                <input id="dlg-manual-44"
                  type="text"
                  placeholder="PT Nusantara / Wirausaha"
                  value={newAlumni.perusahaan}
                  onChange={(e) => setNewAlumni({ ...newAlumni, perusahaan: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#0C2340] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAlumni.siapMentoring}
                  onChange={(e) => setNewAlumni({ ...newAlumni, siapMentoring: e.target.checked })}
                  className="w-4 h-4 rounded text-[#0C2340]"
                />
                Siap Menjadi Mentor
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#0C2340] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAlumni.tampilDiDirektori}
                  onChange={(e) => setNewAlumni({ ...newAlumni, tampilDiDirektori: e.target.checked })}
                  className="w-4 h-4 rounded text-[#0C2340]"
                />
                Tampil di Direktori Anggota
              </label>
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => dialogChange(setManualAlumniOpen)(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border border-slate-300 hover:bg-slate-100 text-[#0C2340]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending('save-alumni')}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-xs sm:text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending('save-alumni') ? 'Menyimpan...' : 'Simpan Alumni'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* MODAL 2: TAMBAH JADWAL KOPDAR                                             */}
      {/* ========================================================================= */}
      <Dialog open={agendaModalOpen} onOpenChange={dialogChange(setAgendaModalOpen)}>
        <DialogContent className="max-w-lg bg-white border border-slate-200 shadow-xl p-6 sm:p-8 rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="space-y-1.5 border-b border-slate-200 pb-3">
            <DialogTitle className="text-xl font-bold text-[#0C2340]">
              {editingAgendaId ? 'Ubah Agenda Kegiatan' : 'Buat Agenda Kegiatan Baru'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#475569]">
              Agenda yang disimpan langsung terbit pada halaman Agenda &amp; Jadwal publik (/kegiatan) dan bisa langsung dingelist oleh anggota.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveAgenda} className="space-y-4 pt-2">
            <FormAlert message={modalError} />
            <div>
              <label htmlFor="dlg-agenda-45" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Judul Acara / Pertemuan *
              </label>
              <input id="dlg-agenda-45"
                type="text"
                required
                placeholder="Contoh: Badminton Bareng IKA UMS Jakarta"
                value={newAgenda.judul}
                onChange={(e) => setNewAgenda({ ...newAgenda, judul: e.target.value })}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dlg-agenda-46" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Jenis Kegiatan *</label>
                <select id="dlg-agenda-46"
                  value={newAgenda.jenis}
                  onChange={(e) => setNewAgenda({ ...newAgenda, jenis: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  {AGENDA_JENIS_OPTIONS.map((jenis) => (
                    <option key={jenis} value={jenis}>
                      {jenis}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="dlg-agenda-47" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Wilayah *</label>
                <select id="dlg-agenda-47"
                  value={newAgenda.wilayah}
                  onChange={(e) => setNewAgenda({ ...newAgenda, wilayah: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  <option value="Lintas Wilayah / Jabodetabek">Lintas Wilayah / Jabodetabek</option>
                  {WILAYAH_JABODETABEK.map((w) => (
                    <option key={w.id} value={w.nama}>
                      {w.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dlg-agenda-48" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Hari &amp; Tanggal *</label>
                <input id="dlg-agenda-48"
                  type="text"
                  required
                  placeholder="Tentative 20 Des 2026 (cek slot free)"
                  value={newAgenda.tanggalWIB}
                  onChange={(e) => setNewAgenda({ ...newAgenda, tanggalWIB: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>

              <div>
                <label htmlFor="dlg-agenda-49" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Waktu WIB</label>
                <input id="dlg-agenda-49"
                  type="text"
                  placeholder="09.00 WIB"
                  value={newAgenda.jamWIB}
                  onChange={(e) => setNewAgenda({ ...newAgenda, jamWIB: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="dlg-agenda-50" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Lokasi Spesifik / Titik Temu *
              </label>
              <input id="dlg-agenda-50"
                type="text"
                required
                placeholder="GINZA SPORT, Ciangsana Cibubur"
                value={newAgenda.lokasi}
                onChange={(e) => setNewAgenda({ ...newAgenda, lokasi: e.target.value })}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div>
              <label htmlFor="dlg-agenda-maps" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Tautan Google Maps (Opsional)
              </label>
              <input id="dlg-agenda-maps"
                type="url"
                placeholder="https://maps.app.goo.gl/..."
                value={newAgenda.mapsUrl}
                onChange={(e) => setNewAgenda({ ...newAgenda, mapsUrl: e.target.value })}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="dlg-agenda-gambar" className="block text-xs font-bold text-[#0C2340] uppercase">
                Banner Acara (Opsional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0C2340] text-xs font-semibold cursor-pointer border border-slate-300">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{uploadingBanner ? 'Mengunggah...' : 'Upload Gambar'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingBanner}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleUploadAgendaBanner(f);
                    }}
                    className="sr-only"
                  />
                </label>
                {newAgenda.gambar && (
                  <button
                    type="button"
                    onClick={() => setNewAgenda({ ...newAgenda, gambar: '' })}
                    className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Hapus Banner
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#475569]">
                Rekomendasi: 1200×675 px (rasio 16:9), format JPG/PNG/WebP, maks 2 MB.
              </p>
              {newAgenda.gambar && (
                <div className="rounded-lg overflow-hidden border border-slate-200 aspect-[16/9] bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={newAgenda.gambar} alt="Preview banner acara" className="w-full h-full object-cover" />
                </div>
              )}
              <input id="dlg-agenda-gambar"
                type="text"
                placeholder="Atau tempel URL / path gambar (/images/...)"
                value={newAgenda.gambar}
                onChange={(e) => setNewAgenda({ ...newAgenda, gambar: e.target.value })}
                className="w-full min-h-[40px] px-3.5 py-2 text-xs rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div>
              <label htmlFor="dlg-agenda-desc" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Deskripsi / Catatan Acara
              </label>
              <textarea id="dlg-agenda-desc"
                rows={3}
                placeholder="Yuk kumpul santai badminton bareng. Yang minat ngelist dulu buat ancer-ancer booking lapangan."
                value={newAgenda.deskripsi}
                onChange={(e) => setNewAgenda({ ...newAgenda, deskripsi: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="dlg-agenda-status" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Status</label>
                <select id="dlg-agenda-status"
                  value={newAgenda.status}
                  onChange={(e) => setNewAgenda({ ...newAgenda, status: e.target.value })}
                  className="w-full min-h-[42px] px-2.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  {AGENDA_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="dlg-agenda-51" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Target Peserta</label>
                <input id="dlg-agenda-51"
                  type="number"
                  min="2"
                  max="1000"
                  value={newAgenda.kapasitas}
                  onChange={(e) => setNewAgenda({ ...newAgenda, kapasitas: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>

              <div>
                <label htmlFor="dlg-agenda-52" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">Penanggung Jawab</label>
                <input id="dlg-agenda-52"
                  type="text"
                  placeholder="Panitia Wilayah"
                  value={newAgenda.penanggungJawab}
                  onChange={(e) => setNewAgenda({ ...newAgenda, penanggungJawab: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => dialogChange(setAgendaModalOpen)(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border border-slate-300 hover:bg-slate-100 text-[#0C2340]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending('save-agenda')}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-xs sm:text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending('save-agenda') ? 'Menyimpan...' : 'Simpan & Terbitkan'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* MODAL 2B: DAFTAR PESERTA NGELIST / RSVP                                   */}
      {/* ========================================================================= */}
      <Dialog open={!!rsvpDialogAgenda} onOpenChange={(open) => !open && setRsvpDialogAgenda(null)}>
        {rsvpDialogAgenda && (
            <DialogContent className="max-w-lg bg-white border border-slate-200 shadow-xl p-6 sm:p-8 rounded-2xl max-h-[85vh] overflow-y-auto">
              <DialogHeader className="space-y-1 border-b border-slate-200 pb-3">
                <DialogTitle className="text-lg font-bold text-[#0C2340]">
                  Peserta Ngelist ({(rsvpParticipants[rsvpDialogAgenda.id] ?? []).length} / {rsvpDialogAgenda.kapasitas})
                </DialogTitle>
                <DialogDescription className="text-xs text-[#475569]">
                  {rsvpDialogAgenda.judul} · {rsvpDialogAgenda.tanggalWIB}
                </DialogDescription>
              </DialogHeader>

              {(rsvpParticipants[rsvpDialogAgenda.id] ?? []).length === 0 ? (
                <p className="text-sm text-[#475569] py-6 text-center">
                  Belum ada anggota yang ngelist untuk agenda ini.
                </p>
              ) : (
                <div className="space-y-2 max-h-[45vh] overflow-y-auto py-2">
                  {(rsvpParticipants[rsvpDialogAgenda.id] ?? []).map((p, idx) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#0C2340]">
                          {idx + 1}. {p.nama} ({p.angkatan})
                        </p>
                        <p className="text-[#475569]">{p.wilayah}</p>
                      </div>
                      {p.whatsapp && (
                        <span className="font-mono text-[#0C2340] shrink-0">{p.whatsapp}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={(rsvpParticipants[rsvpDialogAgenda.id] ?? []).length === 0}
                  onClick={() => copyRsvpListWa(rsvpDialogAgenda, rsvpParticipants[rsvpDialogAgenda.id] ?? [])}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0C2340] text-white text-xs font-semibold hover:bg-[#08182E] disabled:opacity-50 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin List untuk WA
                </button>
                <button
                  type="button"
                  onClick={() => setRsvpDialogAgenda(null)}
                  className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#0C2340] hover:bg-slate-100 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </DialogContent>
        )}
      </Dialog>

      {/* ========================================================================= */}
      {/* MODAL 3: TAMBAH INFO LOKER BARU                                           */}
      {/* ========================================================================= */}
      <Dialog open={lokerModalOpen} onOpenChange={dialogChange(setLokerModalOpen)}>
        <DialogContent className="max-w-xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8 rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="space-y-1.5 border-b border-slate-200 pb-3">
            <DialogTitle className="text-xl font-bold text-[#0C2340]">
              {editingLokerId ? 'Ubah Info Lowongan Kerja' : 'Terbitkan Info Lowongan Kerja Baru'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#475569]">
              Lowongan yang disimpan langsung tampil di halaman publik Mentoring &amp; Kerja (/peluang#loker).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveLoker} className="space-y-4 pt-2">
            <FormAlert message={modalError} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="dlg-loker-53" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Posisi Pekerjaan *
                </label>
                <input id="dlg-loker-53"
                  type="text"
                  required
                  placeholder="Contoh: Frontend Developer"
                  value={newLoker.posisi}
                  onChange={(e) => setNewLoker({ ...newLoker, posisi: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>

              <div>
                <label htmlFor="dlg-loker-54" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Nama Perusahaan / Usaha *
                </label>
                <input id="dlg-loker-54"
                  type="text"
                  required
                  placeholder="Contoh: PT Teknologi Bangsa"
                  value={newLoker.perusahaan}
                  onChange={(e) => setNewLoker({ ...newLoker, perusahaan: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="dlg-loker-55" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Bidang Industri *
                </label>
                <select id="dlg-loker-55"
                  value={newLoker.industri}
                  onChange={(e) => setNewLoker({ ...newLoker, industri: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  <option value="Teknologi Informasi & Software">Teknologi Informasi &amp; Software</option>
                  <option value="Konstruksi & Rekayasa Bangunan">Konstruksi &amp; Rekayasa</option>
                  <option value="Kesehatan, Farmasi & Klinik">Kesehatan &amp; Farmasi</option>
                  <option value="Keuangan, Pajak & Perbankan">Keuangan, Pajak &amp; Perbankan</option>
                  <option value="Sumber Daya Manusia & Rekrutmen">SDM &amp; Manajemen</option>
                  <option value="Hukum, Regulasi & Notaris">Hukum &amp; Legal</option>
                  <option value="Pendidikan, Riset & Bimbel">Pendidikan &amp; Bimbel</option>
                  <option value="Kreatif, Media & Komunikasi">Media &amp; Desain Kreatif</option>
                  <option value="Logistik, Ekspor & Perdagangan">Logistik &amp; Perdagangan</option>
                </select>
              </div>

              <div>
                <label htmlFor="dlg-loker-56" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Wilayah Penempatan *
                </label>
                <select id="dlg-loker-56"
                  value={newLoker.wilayah}
                  onChange={(e) => setNewLoker({ ...newLoker, wilayah: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  {WILAYAH_JABODETABEK.map((w) => (
                    <option key={w.id} value={w.nama}>
                      {w.nama}
                    </option>
                  ))}
                  <option value="Jabodetabek / Remote">Jabodetabek / Remote</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="dlg-loker-57" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Tipe Pekerjaan *
                </label>
                <select id="dlg-loker-57"
                  value={newLoker.tipeKerja}
                  onChange={(e) =>
                    setNewLoker({
                      ...newLoker,
                      tipeKerja: e.target.value as 'Penuh Waktu' | 'Paruh Waktu' | 'Magang' | 'Kontrak',
                    })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  <option value="Penuh Waktu">Penuh Waktu (Full-time)</option>
                  <option value="Paruh Waktu">Paruh Waktu (Part-time)</option>
                  <option value="Magang">Magang (Internship)</option>
                  <option value="Kontrak">Kontrak Proyek (Contract)</option>
                </select>
              </div>

              <div>
                <label htmlFor="dlg-loker-58" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Sistem Kerja *
                </label>
                <select id="dlg-loker-58"
                  value={newLoker.sistemKerja}
                  onChange={(e) =>
                    setNewLoker({
                      ...newLoker,
                      sistemKerja: e.target.value as 'On-site' | 'Hybrid' | 'Remote',
                    })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                >
                  <option value="Hybrid">Hybrid (Sebagian Kantor / Rumah)</option>
                  <option value="On-site">On-site (Wajib di Kantor/Lokasi)</option>
                  <option value="Remote">Remote (Dari Mana Saja)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="dlg-loker-59" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Perkiraan Gaji (Opsional)
                </label>
                <input id="dlg-loker-59"
                  type="text"
                  placeholder="Contoh: Rp 7.000.000 - Rp 10.000.000"
                  value={newLoker.gajiPerkiraan}
                  onChange={(e) => setNewLoker({ ...newLoker, gajiPerkiraan: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>

              <div>
                <label htmlFor="dlg-loker-60" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Alumni UMS Rujukan (Opsional)
                </label>
                <input id="dlg-loker-60"
                  type="text"
                  placeholder="Contoh: Budi Santoso (Informatika '18)"
                  value={newLoker.alumniRujukan}
                  onChange={(e) => setNewLoker({ ...newLoker, alumniRujukan: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="dlg-loker-61" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Kualifikasi &amp; Persyaratan (Pisahkan per baris) *
              </label>
              <textarea id="dlg-loker-61"
                rows={3}
                required
                placeholder={"Contoh:\n- Minimal S1 Informatika / Sistem Informasi\n- Pengalaman React & Next.js minimal 1 tahun\n- Disiplin & terbiasa kerja tim"}
                value={newLoker.kualifikasi}
                onChange={(e) => setNewLoker({ ...newLoker, kualifikasi: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div>
              <label htmlFor="dlg-loker-62" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Deskripsi Tanggung Jawab *
              </label>
              <textarea id="dlg-loker-62"
                rows={3}
                required
                placeholder="Tuliskan tugas harian, tantangan pekerjaan, serta fasilitas kerja..."
                value={newLoker.deskripsi}
                onChange={(e) => setNewLoker({ ...newLoker, deskripsi: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="dlg-loker-63" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Email / Kontak Lamaran *
                </label>
                <input id="dlg-loker-63"
                  type="text"
                  required
                  placeholder="hrd@kantor.com atau WA 0812..."
                  value={newLoker.kontakLamar}
                  onChange={(e) => setNewLoker({ ...newLoker, kontakLamar: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>

              <div>
                <label htmlFor="dlg-loker-64" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Tautan Karir Eksternal (Opsional)
                </label>
                <input id="dlg-loker-64"
                  type="url"
                  placeholder="https://perusahaan.com/karir"
                  value={newLoker.linkLamar}
                  onChange={(e) => setNewLoker({ ...newLoker, linkLamar: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => dialogChange(setLokerModalOpen)(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border border-slate-300 hover:bg-slate-100 text-[#0C2340]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending('save-loker')}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-xs sm:text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending('save-loker') ? 'Menyimpan...' : 'Simpan & Terbitkan Loker'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* MODAL 4: UNGGAH / UBAH DOKUMENTASI & BERITA KEGIATAN                       */}
      {/* ========================================================================= */}
      <Dialog open={beritaModalOpen} onOpenChange={dialogChange(setBeritaModalOpen)}>
        <DialogContent className="max-w-2xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8 rounded-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader className="space-y-1.5 border-b border-slate-200 pb-3">
            <DialogTitle className="text-xl font-bold text-[#0C2340]">
              {editingBeritaId ? 'Ubah Berita & Dokumentasi Kegiatan' : 'Unggah Dokumentasi & Berita Kegiatan'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#475569]">
              Dokumentasi yang ditayangkan otomatis muncul di halaman Cerita (/cerita) dan Beranda publik.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveBerita} className="space-y-4 pt-3">
            <FormAlert message={modalError} />
            {/* Judul Berita */}
            <div>
              <label htmlFor="dlg-berita-65" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Judul Berita / Dokumentasi *
              </label>
              <input id="dlg-berita-65"
                type="text"
                required
                placeholder="Contoh: Kopdar Perdana IKA UMS Jabodetabek Sukses Digelar"
                value={newBerita.judul}
                onChange={(e) => setNewBerita({ ...newBerita, judul: e.target.value })}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340] focus:border-[#0C2340] focus:outline-hidden"
              />
            </div>

            {/* Kategori & Wilayah */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="dlg-berita-66" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Kategori Kegiatan *
                </label>
                <select id="dlg-berita-66"
                  value={newBerita.kategori}
                  onChange={(e) => setNewBerita({ ...newBerita, kategori: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340] focus:border-[#0C2340] focus:outline-hidden"
                >
                  <option value="Kopdar & Temu Alumni">Kopdar &amp; Temu Alumni</option>
                  <option value="Sosial & Pengabdian">Sosial &amp; Pengabdian</option>
                  <option value="Karier & Bisnis">Karier &amp; Bisnis</option>
                  <option value="Info Organisasi">Info Organisasi</option>
                  <option value="Prestasi Alumni">Prestasi Alumni</option>
                </select>
              </div>

              <div>
                <label htmlFor="dlg-berita-67" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Wilayah / Titik Temu
                </label>
                <select id="dlg-berita-67"
                  value={newBerita.wilayah}
                  onChange={(e) => setNewBerita({ ...newBerita, wilayah: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340] focus:border-[#0C2340] focus:outline-hidden"
                >
                  <option value="Seluruh Jabodetabek">Seluruh Jabodetabek</option>
                  {WILAYAH_JABODETABEK.map((w) => (
                    <option key={w.nama} value={w.nama}>
                      {w.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tanggal Pelaksanaan & Penulis */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="dlg-berita-68" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Tanggal Kegiatan *
                </label>
                <input id="dlg-berita-68"
                  type="text"
                  required
                  placeholder="Contoh: 15 Februari 2026"
                  value={newBerita.tanggal}
                  onChange={(e) => setNewBerita({ ...newBerita, tanggal: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340] focus:border-[#0C2340] focus:outline-hidden"
                />
              </div>

              <div>
                <label htmlFor="dlg-berita-69" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                  Penulis / Rilis Oleh
                </label>
                <input id="dlg-berita-69"
                  type="text"
                  placeholder="Pengurus IKA UMS Jabodetabek"
                  value={newBerita.penulis}
                  onChange={(e) => setNewBerita({ ...newBerita, penulis: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340] focus:border-[#0C2340] focus:outline-hidden"
                />
              </div>
            </div>

            {/* Unggah Foto Dokumentasi */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="block text-xs font-bold text-[#0C2340] uppercase">
                Foto Dokumentasi / Cover Berita
              </p>

              {newBerita.fotoUrl ? (
                <div className="relative rounded-lg overflow-hidden border border-slate-300 aspect-[16/9] w-full max-h-56 bg-slate-900">
                  <Image
                    src={newBerita.fotoUrl}
                    alt="Pratinjau Foto Berita"
                    fill
                    sizes="(max-width: 768px) 100vw, 600px"
                    className="object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setNewBerita({ ...newBerita, fotoUrl: '' })}
                    className="absolute top-2 right-2 rounded-md bg-rose-600/90 text-white text-xs font-semibold px-2.5 py-1 hover:bg-rose-700 shadow-sm cursor-pointer"
                  >
                    Ganti / Hapus Foto
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[40px] items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#0C2340] text-white text-xs font-semibold cursor-pointer hover:bg-[#08182E] transition-colors">
                      <Camera className="w-4 h-4" />
                      <span>{fotoUploadLoading ? 'Memproses...' : 'Pilih Foto dari Perangkat'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBeritaPhotoUpload}
                        className="hidden"
                        disabled={fotoUploadLoading}
                      />
                    </label>

                    <div className="text-[11px] text-slate-500">
                      atau pilih preset dokumentasi:
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setNewBerita({
                          ...newBerita,
                          fotoUrl: '/images/hero-kumpul-bolo-pisah.jpg',
                          captionFoto: 'Dokumentasi kopdar silaturahmi alumni UMS Jabodetabek.',
                        })
                      }
                      className="px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Kumpul Alumni
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNewBerita({
                          ...newBerita,
                          fotoUrl: '/images/event-kopdar.jpg',
                          captionFoto: 'Temu akrab alumni UMS di perantauan.',
                        })
                      }
                      className="px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Kopdar Santai
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNewBerita({
                          ...newBerita,
                          fotoUrl: '/images/alumni-gathering-3.jpg',
                          captionFoto: 'Suasana diskusi dan jejaring alumni UMS.',
                        })
                      }
                      className="px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Gathering
                    </button>
                  </div>

                  <input
                    type="text"
                    aria-label="Tautan URL foto dokumentasi"
                    placeholder="Atau masukkan tautan URL foto gambar di sini (https://... atau /images/...)"
                    value={newBerita.fotoUrl}
                    onChange={(e) => setNewBerita({ ...newBerita, fotoUrl: e.target.value })}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-[#0C2340]"
                  />
                </div>
              )}

              {/* Caption Foto */}
              <input
                type="text"
                aria-label="Keterangan foto"
                placeholder="Keterangan foto / caption (contoh: Suasana temu alumni UMS di Tebet)"
                value={newBerita.captionFoto}
                onChange={(e) => setNewBerita({ ...newBerita, captionFoto: e.target.value })}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-[#0C2340]"
              />
            </div>

            {/* Ringkasan Singkat */}
            <div>
              <label htmlFor="dlg-berita-70" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Ringkasan Singkat (Lead / Teaser) *
              </label>
              <textarea id="dlg-berita-70"
                required
                rows={2}
                placeholder="Tulis 1-2 kalimat ringkasan yang menarik perhatian di kartu beranda..."
                value={newBerita.ringkasan}
                onChange={(e) => setNewBerita({ ...newBerita, ringkasan: e.target.value })}
                className="w-full p-3 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340] focus:border-[#0C2340] focus:outline-hidden"
              />
            </div>

            {/* Isi Konten Lengkap */}
            <div>
              <label htmlFor="dlg-berita-71" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                Isi Konten &amp; Narasi Berita Lengkap
              </label>
              <textarea id="dlg-berita-71"
                rows={6}
                placeholder="Ceritakan detail kegiatan, testimoni peserta, hasil musyawarah, susunan acara, dsb..."
                value={newBerita.konten}
                onChange={(e) => setNewBerita({ ...newBerita, konten: e.target.value })}
                className="w-full p-3 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340] focus:border-[#0C2340] focus:outline-hidden"
              />
            </div>

            {/* Status Publikasi */}
            <div className="flex items-center gap-2.5 pt-1">
              <input
                type="checkbox"
                id="berita-publish-checkbox"
                checked={newBerita.published}
                onChange={(e) => setNewBerita({ ...newBerita, published: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#0C2340] focus:ring-[#0C2340]"
              />
              <label htmlFor="berita-publish-checkbox" className="text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer">
                Tayangkan langsung ke web publik (Halaman Cerita &amp; Beranda)
              </label>
            </div>

            {/* Buttons */}
            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => dialogChange(setBeritaModalOpen)(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border border-slate-300 hover:bg-slate-100 text-[#0C2340]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending('save-berita')}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-xs sm:text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending('save-berita') ? 'Menyimpan...' : 'Simpan & Terbitkan Berita'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmRequest !== null}
        title={confirmRequest?.title ?? ''}
        description={confirmRequest?.description ?? ''}
        confirmLabel={confirmRequest?.confirmLabel ?? 'Hapus'}
        pendingLabel={confirmRequest?.pendingLabel}
        pending={confirmRequest ? isPending(confirmRequest.key) : false}
        error={confirmError}
        onConfirm={runConfirm}
        onCancel={cancelConfirm}
      />

      <EmailLoginDialog
        target={emailTarget}
        saved={emailSaved}
        pending={emailTarget ? isPending(`pendaftar:${emailTarget.id}`) : false}
        error={emailError}
        onSave={handleSetEmail}
        onResend={handleResendFromEmailDialog}
        onClose={closeEmailDialog}
      />

      <ManualLinkDialog target={manualLinkTarget} onClose={() => setManualLinkTarget(null)} />

      <AdminToast toast={toast} onDismiss={dismissToast} />

      <Footer />
    </div>
  );
}
