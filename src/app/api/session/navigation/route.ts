import { NextResponse } from 'next/server';
import { getSessionDashboard } from '@/lib/server-auth';

export async function GET() {
  const dashboard = await getSessionDashboard();
  return NextResponse.json(
    { dashboard },
    { headers: { 'Cache-Control': 'no-store, max-age=0', Vary: 'Cookie' } },
  );
}
