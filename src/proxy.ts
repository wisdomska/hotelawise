import { NextResponse, type NextRequest } from 'next/server';
import { contentSecurityPolicy, makeNonce, wantsNonce } from '@/server/platform/csp';
import { previewGate } from '@/server/platform/preview-gate';

/**
 * In production every page is served on APP_URL's host (hotelawise.com, D-79): www and the
 * workers.dev address redirect there, so links, sign-in cookies and search engines see one
 * address. /api/ is left alone so webhooks (Paystack) and health checks work on any host.
 */
function canonicalRedirect(request: NextRequest) {
  if (process.env.APP_ENV !== 'production' || !process.env.APP_URL) return null;
  if (request.nextUrl.pathname.startsWith('/api/')) return null;
  const want = new URL(process.env.APP_URL);
  const host = request.headers.get('host') ?? request.nextUrl.host;
  if (!host || host === want.host || host.startsWith('localhost')) return null;
  const to = new URL(request.nextUrl.pathname + request.nextUrl.search, want);
  return NextResponse.redirect(to, 301);
}

export function proxy(request: NextRequest) {
  const moved = canonicalRedirect(request);
  if (moved) return moved;
  const blocked = previewGate(request, {
    appEnv: process.env.APP_ENV,
    password: process.env.PREVIEW_PASSWORD,
    gate: process.env.PREVIEW_GATE,
  });
  if (blocked) return blocked;
  const dev = process.env.NODE_ENV === 'development';
  const nonce = wantsNonce(request.nextUrl.pathname) ? makeNonce() : null;
  const csp = contentSecurityPolicy(nonce, { dev, https: request.nextUrl.protocol === 'https:' });
  // Next.js reads the nonce from the request's CSP header and stamps its scripts with it.
  const headers = new Headers(request.headers);
  if (nonce) {
    headers.set('x-nonce', nonce);
    headers.set('content-security-policy', csp);
  }
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('content-security-policy', csp);
  if (process.env.APP_ENV !== 'production') res.headers.set('x-robots-tag', 'noindex, nofollow');
  return res;
}

export const config = {
  // Skip Next's static files; everything else (pages and APIs) passes the gate.
  matcher: ['/((?!_next/static|_next/image|favicon.svg).*)'],
};
