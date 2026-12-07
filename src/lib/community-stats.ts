import { cacheLife, cacheTag } from 'next/cache';
import { getApprovedRegionSummary } from './pendaftaran-store';

export interface CommunityStats {
  totalAlumni: number;
  totalMentor: number;
  kawasanCounts: Record<string, number>;
  regionCounts: Record<string, number>;
  /** True when the registration store could not be read; counts are then not meaningful. */
  unavailable?: boolean;
}

export const INITIAL_COMMUNITY_STATS: CommunityStats = {
  totalAlumni: 0,
  totalMentor: 0,
  kawasanCounts: {
    Jakarta: 0,
    Tangerang: 0,
    Bekasi: 0,
    Depok: 0,
    Bogor: 0,
    Karawang: 0,
  },
  regionCounts: {
    'jkt-selatan': 0,
    'jkt-pusat': 0,
    'jkt-barat': 0,
    'jkt-timur': 0,
    'jkt-utara': 0,
    tangerang: 0,
    bekasi: 0,
    depok: 0,
    bogor: 0,
    karawang: 0,
  },
};

export function calculateCommunityStatsFromPendaftar(
  pendaftarList: Array<{
    wilayah?: string;
    siapMentoring?: boolean;
    status: string;
  }>
): CommunityStats {
  const stats: CommunityStats = {
    totalAlumni: 0,
    totalMentor: 0,
    kawasanCounts: {
      Jakarta: 0,
      Tangerang: 0,
      Bekasi: 0,
      Depok: 0,
      Bogor: 0,
      Karawang: 0,
    },
    regionCounts: {
      'jkt-selatan': 0,
      'jkt-pusat': 0,
      'jkt-barat': 0,
      'jkt-timur': 0,
      'jkt-utara': 0,
      tangerang: 0,
      bekasi: 0,
      depok: 0,
      bogor: 0,
      karawang: 0,
    },
  };

  const approved = pendaftarList.filter((p) => p.status === 'disetujui');
  stats.totalAlumni = approved.length;
  stats.totalMentor = approved.filter((p) => Boolean(p.siapMentoring)).length;

  for (const p of approved) {
    const w = (p.wilayah || '').toLowerCase();
    let regionId = '';
    let kawasan = 'Jakarta';

    if (w.includes('selatan') || w === 'jkt-selatan') {
      regionId = 'jkt-selatan';
      kawasan = 'Jakarta';
    } else if (w.includes('pusat') || w === 'jkt-pusat') {
      regionId = 'jkt-pusat';
      kawasan = 'Jakarta';
    } else if (w.includes('barat') || w === 'jkt-barat') {
      regionId = 'jkt-barat';
      kawasan = 'Jakarta';
    } else if (w.includes('timur') || w === 'jkt-timur') {
      regionId = 'jkt-timur';
      kawasan = 'Jakarta';
    } else if (w.includes('utara') || w === 'jkt-utara') {
      regionId = 'jkt-utara';
      kawasan = 'Jakarta';
    } else if (w.includes('tangerang')) {
      regionId = 'tangerang';
      kawasan = 'Tangerang';
    } else if (w.includes('bekasi')) {
      regionId = 'bekasi';
      kawasan = 'Bekasi';
    } else if (w.includes('depok')) {
      regionId = 'depok';
      kawasan = 'Depok';
    } else if (w.includes('bogor')) {
      regionId = 'bogor';
      kawasan = 'Bogor';
    } else if (w.includes('karawang')) {
      regionId = 'karawang';
      kawasan = 'Karawang';
    } else {
      regionId = 'jkt-selatan';
      kawasan = 'Jakarta';
    }

    if (regionId && stats.regionCounts[regionId] !== undefined) {
      stats.regionCounts[regionId]++;
    }
    if (kawasan && stats.kawasanCounts[kawasan] !== undefined) {
      stats.kawasanCounts[kawasan]++;
    }
  }

  return stats;
}

export async function getCommunityStats(): Promise<CommunityStats> {
  'use cache';
  cacheTag('public-community');
  cacheLife('minutes');
  try {
    return calculateCommunityStatsFromPendaftar(await getApprovedRegionSummary());
  } catch {
    return { ...INITIAL_COMMUNITY_STATS, unavailable: true };
  }
}
