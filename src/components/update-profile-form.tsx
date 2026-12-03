'use client';
import { useState } from 'react';
import { updateMyProfile } from '@/app/actions/user-listings';

export function UpdateProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(form: FormData) { setBusy(true); setMessage(''); try { await updateMyProfile(form); setMessage('تم تحديث بياناتك.'); } catch (error) { setMessage(error instanceof Error ? error.message : 'تعذر حفظ البيانات.'); } finally { setBusy(false); } }
  return <form action={submit} className="mt-7 grid gap-4 border-t border-[var(--line)] pt-6 sm:grid-cols-2"><label className="text-sm font-bold">تعديل الاسم<input name="full_name" required minLength={2} defaultValue={fullName} className="mt-2 min-h-11 w-full rounded-xl border border-[var(--line)] bg-transparent px-3"/></label><label className="text-sm font-bold">رقم الهاتف<input name="phone" type="tel" defaultValue={phone} className="mt-2 min-h-11 w-full rounded-xl border border-[var(--line)] bg-transparent px-3"/></label><div className="sm:col-span-2"><button disabled={busy} className="min-h-11 rounded-xl bg-[var(--brand)] px-5 font-bold text-white">{busy?'جارٍ الحفظ…':'حفظ البيانات'}</button>{message&&<p role="status" className="mt-3 text-sm font-semibold">{message}</p>}</div></form>;
}
