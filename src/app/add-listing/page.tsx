import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';
import { UserListingsManager } from '@/components/user-listings-manager';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'أضف إعلانك | القِرش',
  robots: { index: false, follow: false },
};

export default async function AddListingPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login?next=%2Fadd-listing');

  const { data: profile } = await db.from('profiles').select('status').eq('id', user.id).maybeSingle();
  if (!profile || profile.status !== 'active') redirect('/login?reason=unapproved');

  return <div className="app-shell min-h-screen">
    <PublicHeader />
    <section className="page-container py-8">
      <header className="mb-5">
        <p className="eyebrow">مساحة العميل</p>
        <h1 className="mt-1 text-2xl font-black">إضافة إعلانك</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">أضف عقارك أو سيارتك للبيع أو للإيجار لمراجعتها ونشرها.</p>
      </header>
      <UserListingsManager />
    </section>
    <PublicFooter />
  </div>;
}
