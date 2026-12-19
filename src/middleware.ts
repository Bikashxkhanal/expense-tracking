import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const SESSION_COOKIE_NAME = 'paisa_session';

const PUBLIC_PAGES = new Set(['/login', '/register']);

async function hasValidSession(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return false;
  try {
    const secret =
      process.env.JWT_SECRET ||
      (process.env.NODE_ENV === 'production'
        ? ''
        : 'dev-only-insecure-secret-change-in-production');
    if (!secret) return false;
    await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ['HS256'] });
    return true;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Always allow static files & Next internals
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  // Auth routes and cron job route handle their own auth
  if (pathname.startsWith('/api/auth/') || pathname === '/api/jobs/income-credits') {
    return NextResponse.next();
  }

  const authed = await hasValidSession(req);

  // Protect all other /api routes
  if (pathname.startsWith('/api/')) {
    if (!authed) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  // Redirect root to dashboard or login
  if (pathname === '/') {
    const target = authed ? '/dashboard' : '/login';
    return NextResponse.redirect(new URL(target, req.url));
  }

  // Public auth pages: if already signed in, send to dashboard
  if (PUBLIC_PAGES.has(pathname)) {
    if (authed) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    return NextResponse.next();
  }

  // All other pages require auth
  if (!authed) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
