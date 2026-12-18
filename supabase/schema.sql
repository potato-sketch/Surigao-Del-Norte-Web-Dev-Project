-- =====================================================================
-- Explore Surigao del Norte — Supabase (PostgreSQL) schema
-- Run in the Supabase SQL editor, THEN run supabase/seed.sql.
-- Safe to re-run: drops and recreates the app tables (NOT auth.users).
--
-- Normalisation (3NF)
--  * Every table has a single-column or composite primary key, every
--    non-key column depends on the whole key and nothing but the key.
--  * Multi-valued data that used to live in text columns
--    (tours.location = "Guyam, Naked, Daku…", includes = [...]) is split
--    into junction tables: package_spots, package_inclusions.
--  * Repeating lookup values (categories, municipalities, inclusions) are
--    their own tables referenced by FK.
--  * ratings no longer stores user_id: it was transitively dependent on
--    booking_id (booking_id -> user_id), a 3NF violation.
--  * Email/password live only in auth.users (managed by Supabase Auth);
--    profiles only holds data that depends on the user id (full_name).
--  * bookings.total_paid is the amount actually charged at booking time.
--    It is NOT derivable from current columns (package prices can change),
--    so it is a fact of the booking, not a derived value.
-- =====================================================================

drop view if exists public.package_rating_stats;
drop table if exists public.ratings cascade;
drop table if exists public.bookings cascade;
drop table if exists public.package_inclusions cascade;
drop table if exists public.package_spots cascade;
drop table if exists public.inclusions cascade;
drop table if exists public.tour_packages cascade;
drop table if exists public.package_categories cascade;
drop table if exists public.tourist_spots cascade;
drop table if exists public.spot_categories cascade;
drop table if exists public.municipalities cascade;
drop table if exists public.profiles cascade;

-- ---------------------------------------------------------------------
-- Places
-- ---------------------------------------------------------------------
create table public.municipalities (
  municipality_id smallint primary key,
  psgc_code       char(10) not null unique,   -- PSA geographic code, joins to the map boundaries
  name            text not null unique,
  lgu_type        text not null check (lgu_type in ('City', 'Municipality')),
  island_group    text not null check (island_group in ('Mainland', 'Siargao', 'Bucas Grande')),
  description     text
);

create table public.spot_categories (
  spot_category_id smallint primary key,
  name             text not null unique
);

create table public.tourist_spots (
  spot_id          integer primary key,
  municipality_id  smallint not null references public.municipalities on update cascade,
  spot_category_id smallint not null references public.spot_categories on update cascade,
  slug             text not null unique,
  name             text not null,
  description      text not null,
  long_description text,
  image_url        text,
  video_url        text,
  latitude         numeric(8,5) check (latitude between -90 and 90),
  longitude        numeric(8,5) check (longitude between -180 and 180)
);
create index on public.tourist_spots (municipality_id);

-- ---------------------------------------------------------------------
-- Packages
-- ---------------------------------------------------------------------
create table public.package_categories (
  package_category_id smallint primary key,
  name                text not null unique
);

create table public.tour_packages (
  package_id          integer primary key,
  package_category_id smallint not null references public.package_categories on update cascade,
  slug                text not null unique,
  name                text not null,
  short_description   text not null,
  description         text not null,
  price_per_person    numeric(10,2) not null check (price_per_person > 0),
  duration_label      text not null,
  min_guests          smallint not null check (min_guests >= 1),
  max_guests          smallint not null,
  emoji               text,
  image_url           text,
  accent_color        text not null default '#2e9e4f',
  accent_color_dark   text not null default '#1a5e30',
  is_active           boolean not null default true,
  check (max_guests >= min_guests)
);

create table public.package_spots (
  package_id integer  not null references public.tour_packages on delete cascade,
  spot_id    integer  not null references public.tourist_spots on delete restrict,
  stop_order smallint not null check (stop_order >= 1),
  primary key (package_id, spot_id),
  unique (package_id, stop_order)
);
create index on public.package_spots (spot_id);

create table public.inclusions (
  inclusion_id smallint primary key,
  name         text not null unique
);

create table public.package_inclusions (
  package_id   integer  not null references public.tour_packages on delete cascade,
  inclusion_id smallint not null references public.inclusions on delete restrict,
  primary key (package_id, inclusion_id)
);

-- ---------------------------------------------------------------------
-- Users, bookings, ratings
-- ---------------------------------------------------------------------
create table public.profiles (
  user_id    uuid primary key references auth.users on delete cascade,
  full_name  text not null check (length(trim(full_name)) > 0),
  created_at timestamptz not null default now()
);

create table public.bookings (
  booking_id  bigint generated always as identity primary key,
  user_id     uuid    not null references public.profiles on delete cascade,
  package_id  integer not null references public.tour_packages on delete restrict,
  tour_date   date    not null,
  num_guests  smallint not null check (num_guests >= 1),
  total_paid  numeric(12,2) not null check (total_paid >= 0),
  ref_code    text not null unique,
  booked_at   timestamptz not null default now()
);
create index on public.bookings (user_id);
create index on public.bookings (package_id);

create table public.ratings (
  booking_id bigint primary key references public.bookings on delete cascade,
  stars      smallint not null check (stars between 1 and 5),
  review     text,
  rated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------

-- Create a profile row whenever someone signs up through Supabase Auth.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)))
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bookings: the server decides the price, ref code and owner, and checks
-- the guest count and date, so the browser can't tamper with them.
create or replace function public.prepare_booking()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pkg public.tour_packages;
begin
  select * into pkg from public.tour_packages where package_id = new.package_id and is_active;
  if not found then
    raise exception 'Package % is not available', new.package_id;
  end if;
  if new.num_guests < pkg.min_guests or new.num_guests > pkg.max_guests then
    raise exception 'This package allows % to % guests', pkg.min_guests, pkg.max_guests;
  end if;
  if new.tour_date < (now() at time zone 'Asia/Manila')::date then
    raise exception 'Tour date cannot be in the past';
  end if;

  new.user_id    := auth.uid();
  new.total_paid := round(pkg.price_per_person * new.num_guests * 1.12, 2); -- incl. 12% VAT
  new.ref_code   := 'SDN-' || upper(substr(md5(gen_random_uuid()::text), 1, 8));
  new.booked_at  := now();
  return new;
end $$;

create trigger bookings_prepare
  before insert on public.bookings
  for each row execute function public.prepare_booking();

create or replace function public.touch_rating()
returns trigger language plpgsql as $$
begin
  new.rated_at := now();
  return new;
end $$;

create trigger ratings_touch
  before insert or update on public.ratings
  for each row execute function public.touch_rating();

-- ---------------------------------------------------------------------
-- Public aggregate: average rating per package across ALL users.
-- (security_invoker = false so it can aggregate past per-user RLS; it
--  exposes only counts and averages, never who rated.)
-- ---------------------------------------------------------------------
create view public.package_rating_stats
with (security_invoker = false) as
select b.package_id,
       count(r.booking_id)::int            as rating_count,
       round(avg(r.stars)::numeric, 2)     as avg_stars
from public.bookings b
join public.ratings r on r.booking_id = b.booking_id
group by b.package_id;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.municipalities     enable row level security;
alter table public.spot_categories    enable row level security;
alter table public.tourist_spots      enable row level security;
alter table public.package_categories enable row level security;
alter table public.tour_packages      enable row level security;
alter table public.package_spots      enable row level security;
alter table public.inclusions         enable row level security;
alter table public.package_inclusions enable row level security;
alter table public.profiles           enable row level security;
alter table public.bookings           enable row level security;
alter table public.ratings            enable row level security;

-- Catalogue: readable by everyone (signed in or not), writable only from the dashboard.
create policy "catalogue read" on public.municipalities     for select using (true);
create policy "catalogue read" on public.spot_categories    for select using (true);
create policy "catalogue read" on public.tourist_spots      for select using (true);
create policy "catalogue read" on public.package_categories for select using (true);
create policy "catalogue read" on public.tour_packages      for select using (true);
create policy "catalogue read" on public.package_spots      for select using (true);
create policy "catalogue read" on public.inclusions         for select using (true);
create policy "catalogue read" on public.package_inclusions for select using (true);

-- Profiles: you can see and edit only your own.
create policy "own profile read"   on public.profiles for select using (user_id = auth.uid());
create policy "own profile update" on public.profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Bookings: own rows only; cancel only upcoming tours.
create policy "own bookings read"   on public.bookings for select to authenticated using (user_id = auth.uid());
create policy "own bookings create" on public.bookings for insert to authenticated with check (user_id = auth.uid()); -- trigger sets user_id before this check
create policy "own bookings cancel" on public.bookings for delete to authenticated
  using (user_id = auth.uid() and tour_date >= (now() at time zone 'Asia/Manila')::date);

-- Ratings: only for your own bookings, and only after the tour date.
create policy "own ratings read" on public.ratings for select to authenticated
  using (exists (select 1 from public.bookings b where b.booking_id = ratings.booking_id and b.user_id = auth.uid()));
create policy "own ratings write" on public.ratings for insert to authenticated
  with check (exists (select 1 from public.bookings b
                      where b.booking_id = ratings.booking_id and b.user_id = auth.uid()
                        and b.tour_date < (now() at time zone 'Asia/Manila')::date));
create policy "own ratings update" on public.ratings for update to authenticated
  using (exists (select 1 from public.bookings b where b.booking_id = ratings.booking_id and b.user_id = auth.uid()))
  with check (exists (select 1 from public.bookings b
                      where b.booking_id = ratings.booking_id and b.user_id = auth.uid()
                        and b.tour_date < (now() at time zone 'Asia/Manila')::date));

grant select on public.package_rating_stats to anon, authenticated;
grant select, insert, delete on public.bookings to authenticated;
grant select, insert, update on public.ratings to authenticated;
grant select, update on public.profiles to authenticated;
