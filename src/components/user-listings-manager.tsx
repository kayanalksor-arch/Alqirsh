'use client';

import { useEffect, useState } from 'react';
import { CarFront, Home, Pencil, Plus, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { deleteUserListing, saveUserListing } from '@/app/actions/user-listings';
import { addBrandWatermark } from '@/lib/image-watermark';

type Category = 'property_sale' | 'property_rental' | 'vehicle_sale' | 'vehicle_rental';
type Row = Record<string, string | number | null> & { id: string; title: string; status: string; listing_source: string; advertiser_phone: string | null; rejection_reason?: string | null; kind: Category };
const statusLabel: Record<string, string> = { pending_review: 'قيد المراجعة', available: 'منشور', reserved: 'محجوز', rejected: 'مرفوض', sold: 'تم البيع', rented: 'تم التأجير', archived: 'مؤرشف', temporarily_unavailable: 'غير متاح مؤقتاً' };
const kinds: Array<[Category, string]> = [['property_sale','عقار للبيع'],['property_rental','عقار للإيجار'],['vehicle_sale','سيارة للبيع'],['vehicle_rental','سيارة للإيجار']];

function isVehicleCategory(category: Category) {
  return category === 'vehicle_sale' || category === 'vehicle_rental';
}

function storageKind(category: Category): 'property_sale' | 'property_rental' | 'vehicle' {
  return isVehicleCategory(category) ? 'vehicle' : category;
}

export function UserListingsManager() {
  const [rows, setRows] = useState<Row[]>([]); const [loading, setLoading] = useState(true); const [profile, setProfile] = useState<{full_name:string|null;phone:string|null}>({full_name:null,phone:null});
  const [kind, setKind] = useState<Category>('property_sale'); const [editing, setEditing] = useState<Row | null>(null);
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const [images, setImages] = useState<File[]>([]);
  async function load() {
    setLoading(true); const db = createClient(); const { data: { user } } = await db.auth.getUser();
    if (!user) { setRows([]); setLoading(false); return; }
    const { data: currentProfile } = await db.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle();
    setProfile({ full_name: currentProfile?.full_name ?? null, phone: currentProfile?.phone ?? null });
    const results = await Promise.all([
      db.from('sale_offers').select('*').eq('created_by', user.id).eq('listing_source', 'user').neq('status','archived').order('created_at', { ascending: false }),
      db.from('rental_offers').select('*').eq('created_by', user.id).eq('listing_source', 'user').neq('status','archived').order('created_at', { ascending: false }),
      db.from('vehicle_listings').select('*').eq('created_by', user.id).eq('listing_source', 'user').neq('status','archived').order('created_at', { ascending: false }),
    ]);
    setRows([
      ...(results[0].data ?? []).map(row => ({ ...row, kind: 'property_sale' as const })),
      ...(results[1].data ?? []).map(row => ({ ...row, kind: 'property_rental' as const })),
      ...(results[2].data ?? []).map(row => ({ ...row, kind: row.listing_type === 'rent' ? 'vehicle_rental' as const : 'vehicle_sale' as const })),
    ] as Row[]);
    setLoading(false);
  }
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, []);
  async function submit(formData: FormData) {
    setBusy(true); setMessage('');
    try {
      const currentKind = editing?.kind ?? kind;
      formData.set('kind', storageKind(currentKind));
      if (isVehicleCategory(currentKind)) formData.set('listing_type', currentKind === 'vehicle_rental' ? 'rent' : 'sale');
      if (editing) formData.set('id', editing.id);
      if (!String(formData.get('advertiser_name') ?? '').trim() && profile.full_name) formData.set('advertiser_name', profile.full_name);
      if (!String(formData.get('advertiser_phone') ?? '').trim() && profile.phone) formData.set('advertiser_phone', profile.phone);
      const listingId = await saveUserListing(formData);
      if (images.length > 6) throw new Error('يمكن إضافة 6 صور كحد أقصى.');
      const db = createClient();
      for (const [index, source] of images.entries()) {
        if (!['image/jpeg','image/png','image/webp'].includes(source.type) || source.size > 5 * 1024 * 1024) throw new Error('اختر صورة JPG أو PNG أو WebP بحجم لا يتجاوز 5 ميجابايت.');
        const file = await addBrandWatermark(source); const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const path = `user-listings/${listingId}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await db.storage.from('listing-images').upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw new Error(`تعذر رفع الصورة: ${uploadError.message}`);
        if (isVehicleCategory(currentKind)) {
          const publicUrl = db.storage.from('listing-images').getPublicUrl(path).data.publicUrl;
          const { error } = await db.from('vehicle_images').insert({ vehicle_id: listingId, storage_path: path, public_url: publicUrl, sort_order: index, is_primary: index === 0 });
          if (error) throw new Error('تعذر ربط صورة السيارة بالإعلان.');
          if (index === 0) { const { error: primaryError } = await db.from('vehicle_listings').update({ image_url: publicUrl }).eq('id', listingId); if (primaryError) throw new Error('تعذر حفظ صورة الغلاف.'); }
        } else {
          const propertyType = currentKind === 'property_sale' ? 'sale' : 'rental';
          const publicUrl = db.storage.from('listing-images').getPublicUrl(path).data.publicUrl;
          const { error } = await db.from('property_images').insert({ property_type: propertyType, property_id: listingId, image_path: path, image_url: publicUrl, sort_order: index });
          if (error) throw new Error('تعذر ربط صورة العقار بالإعلان.');
        }
      }
      setImages([]); setEditing(null); setMessage('تم حفظ الإعلان وإرساله للمراجعة.'); await load();
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'تعذر حفظ الإعلان.'); }
    finally { setBusy(false); }
  }
  async function remove(row: Row) {
    if (!window.confirm('سيتم إخفاء الإعلان من حسابك. هل تريد المتابعة؟')) return;
    try { await deleteUserListing(storageKind(row.kind), row.id); await load(); setMessage('تم حذف الإعلان.'); } catch (error) { setMessage(error instanceof Error ? error.message : 'تعذر حذف الإعلان.'); }
  }
  const fields: Record<Category, Array<[string,string,string?]>> = {
    property_sale: [['title','عنوان الإعلان'],['property_type','نوع العقار'],['price','السعر','number'],['area','المساحة بالمتر','number'],['location','المحافظة والمدينة'],['address','المنطقة والعنوان التفصيلي'],['bedrooms','عدد الغرف','number'],['bathrooms','عدد الحمامات','number'],['floor','الدور','number'],['facade','الواجهة'],['map_url','رابط الموقع على الخريطة'],['description','وصف العقار'],['advertiser_name','اسم المعلن'],['advertiser_phone','رقم هاتف التواصل','tel']],
    property_rental: [['title','عنوان الإعلان'],['property_type','نوع العقار'],['price','قيمة الإيجار','number'],['area','المساحة بالمتر','number'],['location','المحافظة والمدينة'],['address','المنطقة والعنوان التفصيلي'],['bedrooms','عدد الغرف','number'],['bathrooms','عدد الحمامات','number'],['floor','الدور','number'],['facade','الواجهة'],['map_url','رابط الموقع على الخريطة'],['description','وصف العقار'],['advertiser_name','اسم المعلن'],['advertiser_phone','رقم هاتف التواصل','tel']],
    vehicle_sale: [['title','اسم السيارة أو عنوان الإعلان'],['brand','الماركة'],['model','الموديل'],['variant','الفئة'],['year','سنة الصنع','number'],['price','سعر البيع','number'],['condition','حالة السيارة'],['transmission','ناقل الحركة'],['fuel_type','نوع الوقود'],['mileage','الكيلومترات','number'],['color','اللون'],['location','المحافظة والمنطقة'],['description','وصف السيارة'],['advertiser_name','اسم المعلن'],['advertiser_phone','رقم هاتف التواصل','tel']],
    vehicle_rental: [['title','اسم السيارة أو عنوان الإعلان'],['brand','الماركة'],['model','الموديل'],['variant','الفئة'],['year','سنة الصنع','number'],['daily_price','سعر اليوم للإيجار','number'],['weekly_price','سعر الأسبوع للإيجار','number'],['monthly_price','سعر الشهر للإيجار','number'],['condition','حالة السيارة'],['transmission','ناقل الحركة'],['fuel_type','نوع الوقود'],['mileage','الكيلومترات','number'],['color','اللون'],['location','المحافظة والمنطقة'],['description','وصف السيارة'],['advertiser_name','اسم المعلن'],['advertiser_phone','رقم هاتف التواصل','tel']],
  };
  const activeKind = editing?.kind ?? kind;
  return <main className="space-y-6 p-5 lg:p-9">
    <section className="panel rounded-2xl p-5"><h2 className="text-xl font-black">إعلاناتي</h2><p className="mt-2 text-sm text-[var(--muted)]">أضف عروضك وتابع حالة المراجعة من حسابك.</p>
      <div className="mt-4 flex flex-wrap gap-2">{kinds.map(([value,label]) => <button key={value} type="button" onClick={() => { setEditing(null); setKind(value); }} className={`rounded-xl border px-4 py-2 text-sm font-bold ${kind===value?'border-[var(--brand)] bg-emerald-50 text-[var(--brand)]':'border-[var(--line)]'}`}>{label}</button>)}</div>
      <form key={`${activeKind}-${editing?.id ?? 'new'}`} action={submit} className="mt-5 grid gap-4 sm:grid-cols-2">{isVehicleCategory(activeKind) && <input type="hidden" name="listing_type" value={activeKind === 'vehicle_rental' ? 'rent' : 'sale'} />}{fields[activeKind].map(([name,label,type]) => <label key={name} className={`text-sm font-bold ${name==='description'?'sm:col-span-2':''}`}>{label}<input name={name} type={type ?? 'text'} required={['title','advertiser_phone'].includes(name)} defaultValue={String(editing?.[name] ?? '')} className="mt-2 min-h-11 w-full rounded-xl border border-[var(--line)] bg-transparent px-3"/></label>)}
      <label className="text-sm font-bold sm:col-span-2">صور الإعلان (حتى 6 صور)<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => setImages(Array.from(event.target.files ?? []))} className="mt-2 block w-full rounded-xl border border-[var(--line)] p-3"/></label>
      {images.length>0 && <p className="text-sm text-[var(--muted)] sm:col-span-2">تم اختيار {images.length} صورة</p>}
      <div className="flex items-end gap-2 sm:col-span-2"><button disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand)] px-5 font-bold text-white"><Plus size={17}/>{busy?'جارٍ الحفظ…':editing?'حفظ التعديلات':'إرسال للمراجعة'}</button>{editing && <button type="button" onClick={() => setEditing(null)} className="min-h-11 rounded-xl border border-[var(--line)] px-4">إلغاء</button>}</div></form>
    </section>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-900">{message}</p>}
    <section className="space-y-3">{loading?<p className="text-sm text-[var(--muted)]">جارٍ تحميل إعلاناتك…</p>:rows.length===0?<div className="panel rounded-2xl p-6 text-sm text-[var(--muted)]">لم تضف إعلانات بعد.</div>:rows.map(row=><article key={row.id} className="panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-[var(--brand)]">{isVehicleCategory(row.kind)?<CarFront size={19}/>:<Home size={19}/>}</span><div><h3 className="font-black">{row.title}</h3><p className="mt-1 text-sm text-[var(--muted)]">{kinds.find(([key])=>key===row.kind)?.[1]} · {statusLabel[row.status]??row.status}</p>{row.rejection_reason&&<p className="mt-1 text-sm font-semibold text-red-700">سبب المراجعة: {row.rejection_reason}</p>}</div></div><div className="flex gap-2"><button type="button" onClick={()=>{setEditing(row);setKind(row.kind);window.scrollTo({top:0,behavior:'smooth'});}} className="grid size-10 place-items-center rounded-xl border border-[var(--line)]" aria-label="تعديل الإعلان"><Pencil size={16}/></button><button type="button" onClick={()=>void remove(row)} className="grid size-10 place-items-center rounded-xl border border-[var(--line)] text-red-700" aria-label="حذف الإعلان"><Trash2 size={16}/></button></div></article>)}</section>
  </main>;
}
