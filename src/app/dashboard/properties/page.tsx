import { DashboardShell } from '@/components/dashboard-shell';
import { PropertyManager } from '@/components/property-manager';
import { createClient } from '@/lib/supabase/server';
import { ListingReviewQueue } from '@/components/listing-review-queue';

export default async function PropertiesManagementPage() {
  const db = await createClient();
  const [{ data: sales }, { data: rentals }] = await Promise.all([
    db.from('sale_offers').select('id,title,advertiser_name,advertiser_phone,created_at').eq('listing_source','user').eq('status','pending_review').order('created_at',{ascending:false}),
    db.from('rental_offers').select('id,title,advertiser_name,advertiser_phone,created_at').eq('listing_source','user').eq('status','pending_review').order('created_at',{ascending:false}),
  ]);
  const pending = [...(sales??[]).map(row=>({...row,kind:'property_sale' as const})),...(rentals??[]).map(row=>({...row,kind:'property_rental' as const}))];
  return (
    <DashboardShell>
      <header className="border-b border-[var(--line)] bg-[var(--surface)] px-5 py-5 lg:px-9">
        <p className="eyebrow">إدارة المنصة</p>
        <h1 className="mt-1 text-2xl font-black">إدارة العقارات</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          أضف العقارات المعروضة للبيع والإيجار، عدّلها، وانشر النشط منها في الموقع العام.
        </p>
      </header>
      <div className="px-5 lg:px-9"><ListingReviewQueue initialItems={pending}/></div>
      <PropertyManager />
    </DashboardShell>
  );
}
