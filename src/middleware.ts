import { createServerClient, type SetAllCookies } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import type { Database } from '@/lib/supabase/database.types';

function isShareableReaderRoute(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/saints' ||
    pathname.startsWith('/saints/') ||
    pathname === '/prayers' ||
    pathname.startsWith('/prayers/') ||
    pathname === '/favourites'
  );
}

export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  }) as unknown as SupabaseClient<Database>;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  if (pathname === '/account' || pathname.startsWith('/account/')) {
    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', safeNextPath(`${pathname}${search}`));
      return NextResponse.redirect(loginUrl);
    }
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', safeNextPath(`${pathname}${search}`));
      return NextResponse.redirect(loginUrl);
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.role !== 'admin') {
      return NextResponse.redirect(new URL('/', request.url));
    }

    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  // Shareable reader routes never HTTP-redirect unauthenticated crawlers or browsers;
  // they emit HTTP 200 with strict gate/authenticated headers for OG & Serwist safety.
  if (isShareableReaderRoute(pathname)) {
    if (user) {
      response.headers.set('X-Saintly-Auth', 'authenticated');
      response.headers.set('Cache-Control', 'private, no-cache');
    } else {
      response.headers.set('X-Saintly-Auth', 'gate');
      response.headers.set('Cache-Control', 'private, no-store');
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|api/og/|api/og$|offline/|offline$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2|ttf)$).*)',
  ],
};
