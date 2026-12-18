# Explore Surigao del Norte

A 3D province map plus a tour-booking site for Surigao del Norte, built with
Vite, Three.js and Supabase. The map shows all 21 towns; click one to fly in
and see its tourist spots.

## Setup

1. Install Node.js (https://nodejs.org), then install dependencies:

   ```
   npm install
   ```

2. Create a Supabase project (https://supabase.com) and open **SQL Editor**:
   - run `supabase/schema.sql` (tables, triggers, Row Level Security)
   - run `supabase/seed.sql` (municipalities, tourist spots, packages)

3. Copy `.env.example` to `.env` and fill in your project's values from
   **Project Settings → API**:

   ```
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-public-key
   ```

4. Start the dev server and open the Local URL:

   ```
   npm run dev
   ```

> Supabase Auth has **Confirm email** on by default. New users must click the
> link in their email before signing in; turn it off under
> Authentication → Providers → Email if you don't want that while testing.

## Project layout

| Path | What it is |
| --- | --- |
| `index.html`, `main.js` | Main menu + 3D province map (click a town to see its spots) |
| `src/map-assets.js` | Re-uses the props (palms, huts, boats, bridge, rock arch, waterfall, clouds, rainbow) from `public/SurigaoDelNorteModel.glb` on the map |
| `public/data/province-map.json` | Town shapes for the map, built by `npm run map:build` |
| `landing.html` → `src/landing.js` | Sign in / sign up (Supabase Auth) |
| `tours.html` → `src/tours.js` | Tour packages and tourist spots by municipality, booking |
| `my-adventures.html` → `src/my-adventures.js` | A user's bookings, cancel, ratings |
| `src/api.js` | All Supabase queries |
| `src/data/catalog.js` | Municipalities, tourist spots, packages (single source of truth) |
| `supabase/schema.sql` | 3NF schema, triggers, RLS policies |
| `supabase/seed.sql` | Generated from the catalogue — don't edit by hand |
| `public/` | Static assets: map data, images, videos, music |

## Adding a tourist spot or package

1. Edit `src/data/catalog.js`.
2. Run `npm run db:seed` to regenerate `supabase/seed.sql`, then run it in the
   Supabase SQL editor (it's safe to re-run).
3. Give each spot its real `lat`/`lng`. It appears on the 3D map automatically
   under its town. Points that land just offshore are moved onto the town's
   land (except `Island` spots, which keep their real position).

## Map data

Town boundaries come from
[faeldon/philippines-json-maps](https://github.com/faeldon/philippines-json-maps)
(MIT licence), based on PSA/NAMRIA data. The source file is
`scripts/data/sdn-municipalities.geojson`; `npm run map:build` simplifies it
into `public/data/province-map.json`. Towns are matched to the catalogue by
their PSGC code.

## Build

```
npm run build     # outputs to dist/
npm run preview
```
