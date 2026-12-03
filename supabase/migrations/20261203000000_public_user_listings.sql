-- Add public user owned listings while preserving existing staff workflows.
alter table public.profiles alter column role set default 'member';
alter table public.sale_offers add column if not exists listing_source text not null default 'admin';
alter table public.rental_offers add column if not exists listing_source text not null default 'admin';
alter table public.vehicle_listings add column if not exists listing_source text not null default 'admin';
alter table public.sale_offers add column if not exists advertiser_name text;
alter table public.rental_offers add column if not exists advertiser_name text;
alter table public.sale_offers add column if not exists advertiser_phone text;
alter table public.rental_offers add column if not exists advertiser_phone text;
alter table public.vehicle_listings add column if not exists advertiser_name text;
alter table public.vehicle_listings add column if not exists advertiser_phone text;
alter table public.sale_offers add column if not exists published_at timestamptz;
alter table public.rental_offers add column if not exists published_at timestamptz;
alter table public.vehicle_listings add column if not exists published_at timestamptz;
alter table public.sale_offers add column if not exists rejection_reason text;
alter table public.rental_offers add column if not exists rejection_reason text;
alter table public.vehicle_listings add column if not exists rejection_reason text;

alter table public.sale_offers drop constraint if exists sale_offers_listing_source_check;
alter table public.sale_offers add constraint sale_offers_listing_source_check check (listing_source in ('admin','user'));
alter table public.rental_offers drop constraint if exists rental_offers_listing_source_check;
alter table public.rental_offers add constraint rental_offers_listing_source_check check (listing_source in ('admin','user'));
alter table public.vehicle_listings drop constraint if exists vehicle_listings_listing_source_check;
alter table public.vehicle_listings add constraint vehicle_listings_listing_source_check check (listing_source in ('admin','user'));

-- Existing public records were historically created by staff; keep them public.
update public.sale_offers set published_at = coalesce(published_at, created_at) where status in ('available','reserved');
update public.rental_offers set published_at = coalesce(published_at, created_at) where status in ('available','reserved');
update public.vehicle_listings set published_at = coalesce(published_at, created_at) where status in ('available','reserved');

-- Keep automatic profile creation for email and Google signups, without granting staff roles.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id, full_name, email, phone, role, status)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.email,
          new.raw_user_meta_data->>'phone', 'member', 'active')
  on conflict (id) do update set
    full_name = coalesce(excluded.full_name, profiles.full_name),
    email = coalesce(excluded.email, profiles.email),
    phone = coalesce(excluded.phone, profiles.phone);
  return new;
end;
$$;

-- Select policies are additive, so narrow the old broad manager policy first.
drop policy if exists sale_offer_permission_insert on public.sale_offers;
drop policy if exists sale_offer_permission_update on public.sale_offers;
drop policy if exists rental_offer_permission_insert on public.rental_offers;
drop policy if exists rental_offer_permission_update on public.rental_offers;
drop policy if exists vehicle_permission_insert on public.vehicle_listings;
drop policy if exists vehicle_permission_update on public.vehicle_listings;
drop policy if exists vehicle_listings_granular_insert on public.vehicle_listings;
drop policy if exists vehicle_listings_granular_update on public.vehicle_listings;
drop policy if exists vehicle_images_manager_write on public.vehicle_images;
drop policy if exists section_media_insert on storage.objects;
drop policy if exists section_media_update on storage.objects;
drop policy if exists section_media_delete on storage.objects;
drop policy if exists manager_listing_access on public.sale_offers;
drop policy if exists manager_listing_access on public.rental_offers;
drop policy if exists public_active_listings on public.sale_offers;
drop policy if exists public_active_listings on public.rental_offers;
create policy sale_offers_public_published on public.sale_offers for select to anon, authenticated using (status in ('available','reserved'));
create policy rental_offers_public_published on public.rental_offers for select to anon, authenticated using (status in ('available','reserved'));
drop policy if exists sale_offer_permission_read on public.sale_offers;
drop policy if exists rental_offer_permission_read on public.rental_offers;
create policy sale_offers_owner_read on public.sale_offers for select to authenticated using (created_by = auth.uid());
create policy rental_offers_owner_read on public.rental_offers for select to authenticated using (created_by = auth.uid());
create policy sale_offers_staff_read on public.sale_offers for select to authenticated using (public.has_section_permission('properties.sale.view'));
create policy rental_offers_staff_read on public.rental_offers for select to authenticated using (public.has_section_permission('properties.rent.view'));
create policy sale_offers_insert_owner on public.sale_offers for insert to authenticated with check (created_by = auth.uid() and listing_source = 'user' and status = 'pending_review');
create policy rental_offers_insert_owner on public.rental_offers for insert to authenticated with check (created_by = auth.uid() and listing_source = 'user' and status = 'pending_review');
create policy sale_offers_update_owner on public.sale_offers for update to authenticated using (created_by = auth.uid() and listing_source = 'user') with check (created_by = auth.uid() and listing_source = 'user' and status in ('pending_review','reserved','sold','rented','temporarily_unavailable','unavailable','archived'));
create policy rental_offers_update_owner on public.rental_offers for update to authenticated using (created_by = auth.uid() and listing_source = 'user') with check (created_by = auth.uid() and listing_source = 'user' and status in ('pending_review','reserved','sold','rented','temporarily_unavailable','unavailable','archived'));
create policy sale_offers_staff_insert on public.sale_offers for insert to authenticated with check (public.has_section_permission('properties.sale.create'));
create policy rental_offers_staff_insert on public.rental_offers for insert to authenticated with check (public.has_section_permission('properties.rent.create'));
create policy sale_offers_staff_update on public.sale_offers for update to authenticated using (public.has_section_permission('properties.sale.update') or public.has_section_permission('properties.sale.status') or public.is_platform_manager()) with check (public.has_section_permission('properties.sale.update') or public.has_section_permission('properties.sale.status') or public.is_platform_manager());
create policy rental_offers_staff_update on public.rental_offers for update to authenticated using (public.has_section_permission('properties.rent.update') or public.has_section_permission('properties.rent.status') or public.is_platform_manager()) with check (public.has_section_permission('properties.rent.update') or public.has_section_permission('properties.rent.status') or public.is_platform_manager());
create policy sale_offers_staff_delete on public.sale_offers for delete to authenticated using (public.has_section_permission('properties.sale.delete'));
create policy rental_offers_staff_delete on public.rental_offers for delete to authenticated using (public.has_section_permission('properties.rent.delete'));

drop policy if exists vehicle_listings_public_select on public.vehicle_listings;
drop policy if exists vehicle_permission_read on public.vehicle_listings;
drop policy if exists vehicle_listings_granular_read on public.vehicle_listings;
create policy vehicle_listings_public_select on public.vehicle_listings for select to anon, authenticated using (status in ('available','reserved'));
create policy vehicle_listings_owner_read on public.vehicle_listings for select to authenticated using (created_by = auth.uid());
create policy vehicle_listings_staff_read on public.vehicle_listings for select to authenticated using (public.has_section_permission(case when listing_type='sale' then 'cars.sale.view' else 'cars.rent.view' end));
create policy vehicle_listings_owner_insert on public.vehicle_listings for insert to authenticated with check (created_by=auth.uid() and listing_source='user' and status='pending_review');
create policy vehicle_listings_owner_update on public.vehicle_listings for update to authenticated using (created_by=auth.uid() and listing_source='user') with check (created_by=auth.uid() and listing_source='user' and status in ('pending_review','reserved','sold','rented','temporarily_unavailable','unavailable','archived','withdrawn'));
create policy vehicle_listings_staff_insert on public.vehicle_listings for insert to authenticated with check (public.has_section_permission(case when listing_type='sale' then 'cars.sale.create' else 'cars.rent.create' end));
create policy vehicle_listings_staff_update on public.vehicle_listings for update to authenticated using (public.has_section_permission(case when listing_type='sale' then 'cars.sale.update' else 'cars.rent.update' end) or public.is_platform_manager()) with check (public.has_section_permission(case when listing_type='sale' then 'cars.sale.update' else 'cars.rent.update' end) or public.is_platform_manager());
create policy vehicle_listings_staff_delete on public.vehicle_listings for delete to authenticated using (public.has_section_permission(case when listing_type='sale' then 'cars.sale.delete' else 'cars.rent.delete' end) or public.is_platform_manager());
drop policy if exists property_images_permission_write on public.property_images;
create policy property_images_staff_manage on public.property_images for all to authenticated using (
  (property_type='sale' and (public.has_section_permission('properties.images.manage') or public.is_platform_manager())) or
  (property_type='rental' and (public.has_section_permission('properties.images.manage') or public.is_platform_manager()))
) with check (
  (property_type='sale' and (public.has_section_permission('properties.images.manage') or public.is_platform_manager())) or
  (property_type='rental' and (public.has_section_permission('properties.images.manage') or public.is_platform_manager()))
);
drop policy if exists vehicle_images_permission_write on public.vehicle_images;
create policy vehicle_images_staff_manage on public.vehicle_images for all to authenticated using (public.has_section_permission('cars.images.manage') or public.is_platform_manager()) with check (public.has_section_permission('cars.images.manage') or public.is_platform_manager());
create policy property_images_owner_manage on public.property_images for all to authenticated using (
  (property_type='sale' and exists(select 1 from public.sale_offers s where s.id=property_id and s.created_by=auth.uid() and s.listing_source='user')) or
  (property_type='rental' and exists(select 1 from public.rental_offers r where r.id=property_id and r.created_by=auth.uid() and r.listing_source='user'))
) with check (
  (property_type='sale' and exists(select 1 from public.sale_offers s where s.id=property_id and s.created_by=auth.uid() and s.listing_source='user')) or
  (property_type='rental' and exists(select 1 from public.rental_offers r where r.id=property_id and r.created_by=auth.uid() and r.listing_source='user'))
);
create policy vehicle_images_owner_manage on public.vehicle_images for all to authenticated using (
  exists(select 1 from public.vehicle_listings v where v.id=vehicle_id and v.created_by=auth.uid() and v.listing_source='user')
) with check (
  exists(select 1 from public.vehicle_listings v where v.id=vehicle_id and v.created_by=auth.uid() and v.listing_source='user')
);

-- Owner photos can be inserted only below an owned listing's folder.
drop policy if exists manager_listing_images_write on storage.objects;
create policy listing_images_insert_authorized on storage.objects for insert to authenticated with check (
  bucket_id='listing-images' and (
    public.is_platform_manager() or
    (name like 'user-listings/%' and exists (
      select 1 from public.sale_offers s where s.id::text = split_part(name, '/', 2) and s.created_by=auth.uid() and s.listing_source='user'
      union all
      select 1 from public.rental_offers r where r.id::text = split_part(name, '/', 2) and r.created_by=auth.uid() and r.listing_source='user'
      union all
      select 1 from public.vehicle_listings v where v.id::text = split_part(name, '/', 2) and v.created_by=auth.uid() and v.listing_source='user'
    ))
  )
);
create policy listing_images_delete_authorized on storage.objects for delete to authenticated using (
  bucket_id='listing-images' and ((name like 'user-listings/%' and exists (
    select 1 from public.sale_offers s where s.id::text=split_part(name,'/',2) and s.created_by=auth.uid() and s.listing_source='user'
    union all select 1 from public.rental_offers r where r.id::text=split_part(name,'/',2) and r.created_by=auth.uid() and r.listing_source='user'
    union all select 1 from public.vehicle_listings v where v.id::text=split_part(name,'/',2) and v.created_by=auth.uid() and v.listing_source='user'
  )) or public.is_platform_manager())
);

create index if not exists sale_offers_owner_idx on public.sale_offers(created_by, created_at desc);
create index if not exists rental_offers_owner_idx on public.rental_offers(created_by, created_at desc);
create index if not exists vehicle_listings_owner_idx on public.vehicle_listings(created_by, created_at desc);
