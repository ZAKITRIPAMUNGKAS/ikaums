import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';

export const manualAuthHeaders = { 'Cache-Control': 'private, no-store' };

export function manualAuthError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: manualAuthHeaders });
}

export function manualAuthUnavailable() {
  return manualAuthError('Layanan masuk belum tersedia. Coba lagi atau hubungi pengurus.', 503);
}

export function authDigest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export async function readManualAuthInput(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let input = '';
  let bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 4096) {
        await reader.cancel();
        return null;
      }
      input += decoder.decode(chunk.value, { stream: true });
    }
    const value = JSON.parse(input + decoder.decode());
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
