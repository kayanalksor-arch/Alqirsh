import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') ?? '/dashboard';
  const safeNext = next === '/auth/update-password'
    ? next
    : next === '/add-listing' ? next
      : next === '/dashboard' || next.startsWith('/dashboard/') ? next : '/dashboard';
  const response = NextResponse.redirect(url);
  const redirect = (destination: URL) => {
    response.headers.set('Location', destination.toString());
    return response;
  };
  const redirectToLogin = () => {
    url.pathname = '/login';
    url.search = '';
    url.searchParams.set('reason', 'oauth');
    if (safeNext !== '/dashboard') url.searchParams.set('next', safeNext);
    return redirect(url);
  };

  if (!code) {
    return redirectToLogin();
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items) => items.forEach(({ name, value, options }) => {
        cookieStore.set(name, value, options);
        response.cookies.set(name, value, options);
      }),
    },
  });
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session || !data.user) return redirectToLogin();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user || user.id !== data.user.id) return redirectToLogin();

  url.pathname = safeNext === '/auth/update-password' ? safeNext : '/auth/continue';
  url.search = '';
  if (url.pathname === '/auth/continue') url.searchParams.set('next', safeNext);
  return redirect(url);
}
