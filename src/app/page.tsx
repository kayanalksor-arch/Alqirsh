import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Building2, CarFront, CheckCircle2, Search, Wrench } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';
import { createPublicClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { JsonLd } from '@/components/json-ld';
import type { Metadata } from 'next';
import { localizedMetadata } from '@/lib/metadata';
export async function generateMetadata(): Promise<Metadata> {
  const locale = (await cookies()).get('alqirsh-language')?.value === 'en' ? 'en' : 'ar';
  return localizedMetadata({
  title: locale === 'en' ? 'Properties and Cars for Sale and Rent in Egypt | Alqirsh' : 'عقارات وسيارات للبيع والإيجار في مصر | القرش | Alqirsh',
  description: locale === 'en'
    ? 'Browse properties and cars for sale and rent in Egypt on Alqirsh, and review the published details for each listing.'
    : 'تصفح العقارات والسيارات للبيع والإيجار في مصر على منصة القرش، وراجع التفاصيل المنشورة لكل عرض.',
  alternates: { canonical: '/' },
});
}

import { formatEgpLocalized, publicListingStatuses } from '@/lib/listings';
import { cookies } from 'next/headers';
import { translateEnum } from '@/lib/i18n';
import { translate } from '@/lib/i18n';
import { LocalizedUserContent } from '@/components/localized-user-content';

type Offer = { id: string; title: string; price: number | null; location: string | null; property_type: string | null; imageUrl: string | null; listingType: 'sale' | 'rental' };
type Vehicle = { id: string; title: string; brand: string | null; model: string | null; price: number | null; image_url: string | null };
const destinations = [
  ['/properties/sale', 'عقارات للبيع', 'تصفح عروض البيع المتاحة', Building2], ['/properties/rent', 'عقارات للإيجار', 'اعثر على خيار الإيجار المناسب', Building2], ['/cars/sale', 'سيارات للبيع', 'سيارات معروضة للبيع', CarFront], ['/cars/rent', 'سيارات للإيجار', 'سيارات متاحة للإيجار', CarFront],
] as const;

export default async function Home() {
  const locale = (await cookies()).get('alqirsh-language')?.value === 'en' ? 'en' : 'ar';
  let properties: Offer[] = []; let vehicles: Vehicle[] = [];
  if (isSupabaseConfigured) try {
    const db = createPublicClient();
    const [sales, rentals, cars] = await Promise.all([
      db.from('sale_offers').select('id,title,price,location,property_type').in('status', publicListingStatuses).order('created_at', { ascending: false }).limit(4),
      db.from('rental_offers').select('id,title,price,location,property_type').in('status', publicListingStatuses).order('created_at', { ascending: false }).limit(4),
      db.from('vehicle_listings').select('id,title,brand,model,price,image_url').in('status', publicListingStatuses).order('created_at', { ascending: false }).limit(4),
    ]);
    const saleIds = (sales.data ?? []).map((item) => item.id);
    const rentalIds = (rentals.data ?? []).map((item) => item.id);
    const [saleMedia, rentalMedia] = await Promise.all([
      db.from('property_images').select('property_id,image_url,image_path').eq('property_type', 'sale').in('property_id', saleIds).order('sort_order'),
      db.from('property_images').select('property_id,image_url,image_path').eq('property_type', 'rental').in('property_id', rentalIds).order('sort_order'),
    ]);
    const mediaUrl = (item: { image_url: string | null; image_path: string | null }) => item.image_url || (item.image_path ? db.storage.from('listing-images').getPublicUrl(item.image_path).data.publicUrl : null);
    const saleImages = new Map((saleMedia.data ?? []).filter((item) => mediaUrl(item)).map((item) => [item.property_id, mediaUrl(item)!]));
    const rentalImages = new Map((rentalMedia.data ?? []).filter((item) => mediaUrl(item)).map((item) => [item.property_id, mediaUrl(item)!]));
    properties = [...(sales.data ?? []).map((item) => ({ ...item, imageUrl: saleImages.get(item.id) ?? null, listingType: 'sale' as const })), ...(rentals.data ?? []).map((item) => ({ ...item, imageUrl: rentalImages.get(item.id) ?? null, listingType: 'rental' as const }))].slice(0, 4); vehicles = (cars.data ?? []) as Vehicle[];
  } catch { /* The empty states below remain intentional and usable. */ }
  const structuredData = [
    { '@context': 'https://schema.org', '@type': 'Organization', '@id': 'https://alqirsh.online/#organization', name: 'القرش | Alqirsh', alternateName: 'Alqirsh', url: 'https://alqirsh.online', logo: 'https://alqirsh.online/brand/alqirsh-logo.png' },
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': 'https://alqirsh.online/#website', name: 'القرش | Alqirsh', alternateName: 'Alqirsh', url: 'https://alqirsh.online', inLanguage: locale === 'en' ? 'en-EG' : 'ar-EG', publisher: { '@id': 'https://alqirsh.online/#organization' } },
  ];
  return <main className="app-shell min-h-screen"><JsonLd data={structuredData} /><PublicHeader />
    <section className="hero-shell"><div className="page-container py-10 sm:py-14"><p className="eyebrow text-[var(--on-brand-muted)]">القِرش | عقارات وسيارات</p><h1 className="mt-3 max-w-3xl text-4xl font-black leading-tight text-white sm:text-5xl">اكتشف العقار والسيارة المناسبة لك</h1><p className="mt-4 max-w-2xl text-sm leading-8 text-[var(--on-brand-muted)] sm:text-base">استعرض العروض المتاحة للبيع والإيجار من مكان واحد، وراجع التفاصيل المنشورة قبل التواصل.</p><div className="mt-8 grid max-w-4xl gap-3 rounded-2xl bg-white p-3 shadow-[0_18px_50px_rgb(3_26_20_/_22%)] md:grid-cols-[1fr_1fr_auto]"><Link href="/properties" className="flex min-h-12 items-center gap-3 rounded-xl border border-[var(--line)] px-4 text-sm font-bold text-[var(--ink)]"><Building2 size={18} className="text-[var(--brand)]" />البحث في العقارات</Link><Link href="/cars" className="flex min-h-12 items-center gap-3 rounded-xl border border-[var(--line)] px-4 text-sm font-bold text-[var(--ink)]"><CarFront size={18} className="text-[var(--brand)]" />البحث في السيارات</Link><Link href="/properties" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-white"><Search size={17} />استعرض العروض</Link></div></div></section>
    <section className="page-container pt-8"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2">{destinations.map(([href, label, detail, Icon]) => <Link key={href} href={href} className="feature-link group"><span className="grid size-11 place-items-center rounded-xl bg-[var(--primary-soft)] text-[var(--brand)]"><Icon size={20}/></span><span><b className="block">{locale === 'en' ? translate(label, 'en') : label}</b><small>{locale === 'en' ? translate(detail, 'en') : detail}</small></span><ArrowLeft className="mr-auto size-4 text-[var(--muted)] transition group-hover:-translate-x-1 group-hover:text-[var(--brand)]" /></Link>)}</div><div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5"><div><p className="font-black">لديك عقار أو سيارة للبيع أو الإيجار؟</p><p className="mt-1 text-sm text-[var(--muted)]">سجّل الدخول أو أنشئ حساباً مجانياً لإضافة إعلانك ومتابعة مراجعته.</p></div><Link href="/add-listing" className="inline-flex min-h-11 items-center rounded-xl bg-[var(--brand)] px-5 font-bold text-white">أضف إعلانك</Link></div></section>
    <section className="page-container"><SectionHeading eyebrow="عروض متاحة" title="أحدث العقارات" href="/properties" /><div className="listing-grid">{properties.length ? properties.map((item) => <Link key={item.id} href={`/properties/${item.id}${item.listingType === 'rental' ? '?type=rental' : ''}`} className="listing-card"><div className="relative aspect-[16/9] bg-[var(--muted-surface)]">{item.imageUrl ? <Image src={item.imageUrl} alt={item.title} fill sizes="(max-width: 639px) calc(50vw - 1.125rem), (max-width: 1023px) calc(50vw - 1.5rem), (max-width: 1279px) calc(33.333vw - 1.5rem), 18rem" className="object-cover" /> : <span className="listing-placeholder"><Building2 size={28}/></span>}</div><div className="p-4"><p className="text-xs font-bold text-[var(--brand)]">{item.property_type ? translateEnum(item.property_type, locale) : locale === 'en' ? 'Property' : 'عقار'}</p><h3 className="mt-2 line-clamp-1 font-black"><LocalizedUserContent value={item.title} /></h3><p className="mt-2 text-sm text-[var(--muted)]"><LocalizedUserContent value={item.location ?? (locale === 'en' ? 'Location not specified' : 'الموقع غير محدد')} /></p><strong className="mt-4 block text-lg text-[var(--brand)]">{formatEgpLocalized(item.price, locale)}</strong></div></Link>) : <EmptyListing title="لا توجد عقارات متاحة حاليًا" href="/properties" />}</div></section>
    <section className="page-container pt-0"><SectionHeading eyebrow="عروض متاحة" title="أحدث السيارات" href="/cars" /><div className="listing-grid">{vehicles.length ? vehicles.map((item) => <Link key={item.id} href={`/cars/${item.id}`} className="listing-card"><div className="relative aspect-[16/9] bg-[var(--muted-surface)]">{item.image_url ? <Image src={item.image_url} alt={item.title} fill sizes="(max-width: 639px) calc(50vw - 1.125rem), (max-width: 1023px) calc(50vw - 1.5rem), (max-width: 1279px) calc(33.333vw - 1.5rem), 18rem" className="object-cover" /> : <span className="listing-placeholder"><CarFront size={28}/></span>}</div><div className="p-4"><p className="text-xs font-bold text-[var(--brand)]">{item.brand || item.model ? <><LocalizedUserContent value={item.brand} /> · <LocalizedUserContent value={item.model} /></> : locale === 'en' ? 'Car' : 'سيارة'}</p><h3 className="mt-2 line-clamp-1 font-black"><LocalizedUserContent value={item.title} /></h3><strong className="mt-4 block text-lg text-[var(--brand)]">{formatEgpLocalized(item.price, locale)}</strong></div></Link>) : <EmptyListing title="لا توجد سيارات متاحة حاليًا" href="/cars" />}</div></section>
    <section className="page-container pt-0"><div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]"><article className="panel rounded-3xl p-6 sm:p-8"><p className="eyebrow">خدمات القِرش</p><h2 className="mt-2 text-2xl font-black">عقارات وسيارات للبيع والإيجار</h2><div className="mt-6 grid gap-4 sm:grid-cols-2"><Service icon={CheckCircle2} title="عروض العقارات" text="تصفح عروض البيع والإيجار وراجع تفاصيل كل عقار قبل التواصل."/><Service icon={CarFront} title="عروض السيارات" text="تصفح السيارات المتاحة للبيع أو الإيجار ومواصفاتها المنشورة."/><Service icon={Wrench} title="أدوات إدارة الأملاك" text="تتوفر أدوات داخلية لإدارة العقارات والوحدات والعقود والصيانة للحسابات المخولة."/></div></article><aside className="rounded-3xl bg-[var(--accent-surface)] p-6 sm:p-8"><p className="eyebrow text-[var(--accent-foreground)]">هل تحتاج مساعدة؟</p><h2 className="mt-2 text-2xl font-black">تواصل مع فريق القِرش</h2><p className="mt-3 text-sm leading-7 text-[var(--muted)]">استخدم المساعد الظاهر على الموقع للبحث عن العقارات والسيارات، أو تواصل مع الفريق للاستفسارات.</p><Link href="/contact" className="mt-6 inline-flex rounded-xl bg-[var(--brand)] px-5 py-3 text-sm font-bold text-white">تواصل معنا</Link></aside></div></section><PublicFooter /></main>;
}
function SectionHeading({ eyebrow, title, href }: { eyebrow: string; title: string; href: string }) { return <div className="mb-5 flex items-end justify-between gap-4"><div><p className="eyebrow">{eyebrow}</p><h2 className="mt-1 text-2xl font-black">{title}</h2></div><Link href={href} className="text-sm font-bold text-[var(--brand)]">عرض الكل</Link></div>; }
function EmptyListing({ title, href }: { title: string; href: string }) { return <div className="panel col-span-full rounded-2xl p-8 text-center"><p className="font-bold">{title}</p><Link href={href} className="mt-3 inline-block text-sm font-bold text-[var(--brand)]">تصفح القسم</Link></div>; }
function Service({ icon: Icon, title, text }: { icon: typeof CheckCircle2; title: string; text: string }) { return <div className="rounded-2xl bg-[var(--canvas)] p-4"><Icon className="text-[var(--brand)]" size={20}/><h3 className="mt-3 font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-[var(--muted)]">{text}</p></div>; }
