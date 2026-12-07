export function loginDestination(role: 'member' | 'admin', next: unknown): '/app' | '/admin' | '/direktori' {
  if (role === 'admin') return '/admin';
  return next === '/direktori' ? '/direktori' : '/app';
}
