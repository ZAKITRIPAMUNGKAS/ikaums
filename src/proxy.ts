import { NextResponse } from 'next/server';

export function proxy() {
  const response = NextResponse.next();

  // Rute anggota & pengurus tidak boleh diindeks mesin pencari atau di-cache publik.
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Vary', 'Cookie');

  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/app/:path*', '/direktori/:path*'],
};
