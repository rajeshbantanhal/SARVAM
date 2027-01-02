import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from '../../../lib/supabase/server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const authType = request.nextUrl.searchParams.get('type');

  if (!code) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error('Supabase auth callback failed:', error);
    return NextResponse.redirect(new URL('/login?error=auth', request.url));
  }

  const { data: authData, error: sessionError } = await supabase.auth.getUser();
  if (sessionError || !authData.user) {
    console.error(
      'Supabase auth callback did not establish a user session:',
      sessionError ?? 'No authenticated user was returned.'
    );
    return NextResponse.redirect(new URL('/login?error=auth', request.url));
  }

  const destination = authType === 'recovery' ? '/reset-password' : '/';
  return NextResponse.redirect(new URL(destination, request.url));
}
