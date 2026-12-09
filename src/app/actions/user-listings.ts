'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

type ListingKind = 'property_sale' | 'property_rental' | 'vehicle';
const tables = { property_sale: 'sale_offers', property_rental: 'rental_offers', vehicle: 'vehicle_listings' } as const;

async function ownerClient() {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) throw new Error('يجب تسجيل الدخول قبل إدارة الإعلانات.');
  const { data: profile } = await db.from('profiles').select('id,full_name,phone,status').eq('id', user.id).maybeSingle();
  if (!profile || profile.status !== 'active') throw new Error('الحساب غير نشط.');
  return { db, user, profile };
}

const value = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const optional = (form: FormData, key: string) => value(form, key) || null;
const numeric = (form: FormData, key: string) => { const raw = value(form, key); if (!raw) return null; const n = Number(raw); if (!Number.isFinite(n) || n < 0) throw new Error('تحقق من صحة الأرقام المدخلة.'); return n; };

export async function saveUserListing(form: FormData) {
  const kind = value(form, 'kind') as ListingKind;
  if (!(kind in tables)) throw new Error('نوع الإعلان غير صالح.');
  const { db, user, profile } = await ownerClient();
  const advertiserName = optional(form, 'advertiser_name') || profile.full_name || user.user_metadata.full_name || user.email || 'معلن';
  const advertiserPhone = optional(form, 'advertiser_phone') || profile.phone;
  if (!advertiserPhone) throw new Error('أدخل رقم هاتف التواصل معك في هذا الإعلان.');
  const id = optional(form, 'id');
  const existing = id ? await db.from(tables[kind]).select('id,created_by,listing_source,listing_type').eq('id', id).maybeSingle() : null;
  if (id && (existing?.error || existing?.data?.created_by !== user.id || existing?.data?.listing_source !== 'user')) throw new Error('لا تملك صلاحية تعديل هذا الإعلان.');
  const priorStatus = existing ? await db.from(tables[kind]).select('status').eq('id', id).maybeSingle() : null;
  const status = existing ? ((priorStatus?.data?.status === 'pending_review' || priorStatus?.data?.status === 'archived') ? 'pending_review' : String(priorStatus?.data?.status ?? 'pending_review')) : 'pending_review';
  const payload: Record<string, unknown> = {
    title: value(form, 'title'), description: optional(form, 'description'), location: optional(form, 'location'),
    price: numeric(form, 'price'), created_by: user.id, listing_source: 'user', advertiser_name: advertiserName,
    advertiser_phone: advertiserPhone, status: status || 'pending_review', updated_at: new Date().toISOString(),
  };
  if (String(payload.title).length < 4) throw new Error('اكتب عنواناً واضحاً للإعلان.');
  if (kind === 'property_sale' || kind === 'property_rental') {
    payload.property_type = optional(form, 'property_type'); payload.address = optional(form, 'address'); payload.area = numeric(form, 'area');
    payload.bedrooms = numeric(form, 'bedrooms'); payload.bathrooms = numeric(form, 'bathrooms'); payload.floor = numeric(form, 'floor');
    payload.facade = optional(form, 'facade'); payload.map_url = optional(form, 'map_url');
  } else {
    const listingType = value(form, 'listing_type');
    if (listingType !== 'rent' && listingType !== 'sale') throw new Error('حدد إذا كانت السيارة للبيع أو للإيجار.');
    payload.listing_type = listingType;
    payload.brand = optional(form, 'brand'); payload.model = optional(form, 'model'); payload.variant = optional(form, 'variant');
    payload.year = numeric(form, 'year'); payload.condition = optional(form, 'condition') || 'used';
    payload.daily_price = numeric(form, 'daily_price'); payload.weekly_price = numeric(form, 'weekly_price'); payload.monthly_price = numeric(form, 'monthly_price');
    payload.fuel_type = optional(form, 'fuel_type'); payload.transmission = optional(form, 'transmission'); payload.mileage = numeric(form, 'mileage');
    payload.color = optional(form, 'color');
    if (payload.listing_type === 'rent') payload.price = null;
    else { payload.daily_price = null; payload.weekly_price = null; payload.monthly_price = null; }
  }
  if (existing && status !== 'pending_review') {
    delete payload.status;
    delete payload.published_at;
    delete payload.created_by;
    delete payload.listing_source;
    delete payload.advertiser_name;
    delete payload.advertiser_phone;
  }
  if (existing && (priorStatus?.data?.status === 'available' || priorStatus?.data?.status === 'reserved')) {
    const { data: current } = await db.from(tables[kind]).select('status').eq('id', id).maybeSingle();
    const requestedValues = kind === 'vehicle' ? ['title','brand','model','variant','year','price','daily_price','weekly_price','monthly_price','condition','fuel_type','transmission','mileage','color','location','description'] : ['title','property_type','price','area','bedrooms','bathrooms','floor','facade','location','address','map_url','description'];
    const changed = requestedValues.some((key) => String((existing.data as Record<string, unknown>)[key] ?? '') !== String(payload[key] ?? ''));
    if (changed) { payload.status = 'pending_review'; payload.rejection_reason = null; }
    else payload.status = current?.status ?? 'available';
  }
  if (existing && kind === 'vehicle' && existing.data?.listing_type !== payload.listing_type) payload.status = 'pending_review';
  if (!existing || payload.status === 'pending_review') payload.published_at = null;
  const result = existing
    ? await db.from(tables[kind]).update(payload).eq('id', id).select('id').maybeSingle()
    : await db.from(tables[kind]).insert(payload).select('id').single();
  if (result.error || !result.data) { console.error('تعذر حفظ إعلان المستخدم.', result.error); throw new Error('تعذر حفظ الإعلان. راجع البيانات وحاول مرة أخرى.'); }
  revalidatePath('/dashboard'); revalidatePath('/dashboard/my-listings'); revalidatePath('/add-listing'); revalidatePath('/');
  return result.data.id as string;
}

export async function deleteUserListing(kind: ListingKind, id: string) {
  if (!(kind in tables) || !id) throw new Error('بيانات الإعلان غير صحيحة.');
  const { db, user } = await ownerClient();
  const { data, error } = await db.from(tables[kind]).update({ status: 'archived', updated_at: new Date().toISOString() })
    .eq('id', id).eq('created_by', user.id).eq('listing_source', 'user').select('id').maybeSingle();
  if (error || !data) throw new Error('تعذر حذف الإعلان أو أنه لم يعد متاحاً.');
  revalidatePath('/dashboard/my-listings'); revalidatePath('/add-listing'); revalidatePath('/');
}

export async function updateMyProfile(form: FormData) {
  const { db, user } = await ownerClient();
  const full_name = value(form, 'full_name'); const phone = optional(form, 'phone');
  if (full_name.length < 2) throw new Error('اكتب الاسم الكامل.');
  const { error } = await db.from('profiles').update({ full_name, phone, updated_at: new Date().toISOString() }).eq('id', user.id);
  if (error) throw new Error('تعذر تحديث بيانات الحساب.');
  revalidatePath('/dashboard/profile');
}
