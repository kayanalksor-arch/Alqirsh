'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

const tables = { property_sale: 'sale_offers', property_rental: 'rental_offers', vehicle: 'vehicle_listings' } as const;
type Kind = keyof typeof tables;
export async function reviewUserListing(kind: Kind, id: string, decision: 'publish' | 'reject', reason = '') {
  if (!(kind in tables) || !id || (decision === 'reject' && reason.trim().length < 3)) throw new Error('بيانات مراجعة الإعلان غير مكتملة.');
  const db = await createClient(); const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('يجب تسجيل الدخول.');
  const { data: profile } = await db.from('profiles').select('role,status').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin' || profile.status !== 'active') throw new Error('هذه العملية متاحة لمدير النظام فقط.');
  const table = tables[kind];
  const { data: listing, error: lookupError } = await db.from(table).select('id,status,listing_source').eq('id', id).maybeSingle();
  if (lookupError || !listing || listing.listing_source !== 'user' || listing.status !== 'pending_review') throw new Error('الإعلان غير موجود أو ليس بانتظار المراجعة.');
  if (decision === 'publish') {
    const { error } = await db.from(table).update({ status: 'available', published_at: new Date().toISOString(), rejection_reason: null }).eq('id', id);
    if (error) throw new Error('تعذر نشر الإعلان.');
  } else {
    const { error } = await db.from(table).update({ status: 'pending_review', rejection_reason: reason.trim() }).eq('id', id);
    if (error) throw new Error('تعذر حفظ سبب الرفض.');
  }
  revalidatePath('/dashboard/properties'); revalidatePath('/dashboard/cars'); revalidatePath('/dashboard/my-listings');
  revalidatePath('/'); revalidatePath('/properties'); revalidatePath('/cars');
}
