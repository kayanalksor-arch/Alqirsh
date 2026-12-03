import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/dashboard-shell';
import { UserListingsManager } from '@/components/user-listings-manager';
import { createClient } from '@/lib/supabase/server';

export default async function MyListingsPage() {
  const db = await createClient(); const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login?next=%2Fdashboard%2Fmy-listings');
  const { data: profile } = await db.from('profiles').select('role,status').eq('id', user.id).maybeSingle();
  if (!profile || profile.status !== 'active') redirect('/login?reason=unapproved');
  return <DashboardShell><header className="border-b border-[var(--line)] bg-[var(--surface)] px-5 py-5 lg:px-9"><p className="eyebrow">مساحة العميل</p><h1 className="mt-1 text-2xl font-black">إعلاناتي</h1></header><UserListingsManager /></DashboardShell>;
}
