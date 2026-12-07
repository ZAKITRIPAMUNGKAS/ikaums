import { NextResponse } from 'next/server';
import { getApprovedAlumniProfiles } from '@/lib/pendaftaran-store';
import { getServerSession } from '@/lib/server-auth';

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
  try {
    if (!await getServerSession()) {
      return NextResponse.json({ error: 'Masuk untuk membuka Direktori Anggota.' }, { status: 401, headers });
    }
    return NextResponse.json(await getApprovedAlumniProfiles(), { headers });
  } catch {
    return NextResponse.json({ error: 'Direktori belum dapat dimuat. Coba lagi.' }, { status: 503, headers });
  }
}
