import { NextResponse } from 'next/server';
import { getCurrentUser, promoteVerifiedInitialAdmin } from '@/lib/auth/guards';

export async function POST() {
  try {
    const { user } = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const promoted = await promoteVerifiedInitialAdmin(user);
    return NextResponse.json({ ok: true, promoted });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not verify profile' }, { status: 500 });
  }
}
