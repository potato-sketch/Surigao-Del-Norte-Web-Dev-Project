# Explore Surigao del Norte — Database Design

Database: **PostgreSQL on Supabase** · Schema: `public` · Source: [`supabase/schema.sql`](../supabase/schema.sql)
Normal form: **3NF** (also BCNF: every determinant is a candidate key).

---

## 1. Entity–Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS          ||--||   PROFILES            : "has"
    PROFILES            ||--o{   BOOKINGS            : "makes"
    TOUR_PACKAGES       ||--o{   BOOKINGS            : "is booked in"
    BOOKINGS            ||--o|   RATINGS             : "receives"

    MUNICIPALITIES      ||--o{   TOURIST_SPOTS       : "contains"
    SPOT_CATEGORIES     ||--o{   TOURIST_SPOTS       : "classifies"

    PACKAGE_CATEGORIES  ||--o{   TOUR_PACKAGES       : "classifies"
    TOUR_PACKAGES       ||--|{   PACKAGE_SPOTS       : "visits"
    TOURIST_SPOTS       ||--o{   PACKAGE_SPOTS       : "is a stop in"
    TOUR_PACKAGES       ||--o{   PACKAGE_INCLUSIONS  : "includes"
    INCLUSIONS          ||--o{   PACKAGE_INCLUSIONS  : "is included in"

    AUTH_USERS {
        uuid id PK "managed by Supabase Auth"
        text email
    }
    PROFILES {
        uuid user_id PK, FK
        text full_name
        timestamptz created_at
    }
    MUNICIPALITIES {
        smallint municipality_id PK
        char psgc_code UK
        text name UK
        text lgu_type
        text island_group
        text description
    }
    SPOT_CATEGORIES {
        smallint spot_category_id PK
        text name UK
    }
    TOURIST_SPOTS {
        integer spot_id PK
        smallint municipality_id FK
        smallint spot_category_id FK
        text slug UK
        text name
        text description
        text long_description
        text image_url
        text video_url
        numeric latitude
        numeric longitude
    }
    PACKAGE_CATEGORIES {
        smallint package_category_id PK
        text name UK
    }
    TOUR_PACKAGES {
        integer package_id PK
        smallint package_category_id FK
        text slug UK
        text name
        text short_description
        text description
        numeric price_per_person
        text duration_label
        smallint min_guests
        smallint max_guests
        text emoji
        text image_url
        text accent_color
        text accent_color_dark
        boolean is_active
    }
    PACKAGE_SPOTS {
        integer package_id PK, FK
        integer spot_id PK, FK
        smallint stop_order
    }
    INCLUSIONS {
        smallint inclusion_id PK
        text name UK
    }
    PACKAGE_INCLUSIONS {
        integer package_id PK, FK
        smallint inclusion_id PK, FK
    }
    BOOKINGS {
        bigint booking_id PK
        uuid user_id FK
        integer package_id FK
        date tour_date
        smallint num_guests
        numeric total_paid
        text ref_code UK
        timestamptz booked_at
    }
    RATINGS {
        bigint booking_id PK, FK
        smallint stars
        text review
        timestamptz rated_at
    }
```

**Reading the diagram**

| Relationship | Cardinality | Meaning |
| --- | --- | --- |
| auth.users → profiles | 1 : 1 | Every signed-up user gets exactly one profile (created by a trigger). |
| profiles → bookings | 1 : 0..N | A user can make many bookings. |
| tour_packages → bookings | 1 : 0..N | A package can be booked many times. |
| bookings → ratings | 1 : 0..1 | A booking can be rated at most once. |
| municipalities → tourist_spots | 1 : 0..N | A town has zero or more tourist spots. |
| spot_categories → tourist_spots | 1 : 0..N | Each spot has one category (Beach, Cave, …). |
| package_categories → tour_packages | 1 : 0..N | Each package has one category (Island, Adventure, …). |
| tour_packages ↔ tourist_spots | M : N via **package_spots** | A package visits many spots in order; a spot can be in many packages. |
| tour_packages ↔ inclusions | M : N via **package_inclusions** | A package includes many items; an item is in many packages. |

---

## 2. Data Dictionary

Legend — **PK** primary key · **FK** foreign key · **UK** unique · **NN** not null

### 2.1 `municipalities`
The 21 cities/municipalities of Surigao del Norte.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| municipality_id | smallint | PK | NN | — | | Town identifier. |
| psgc_code | char(10) | UK | NN | — | | Philippine Standard Geographic Code; links the town to its map boundary. |
| name | text | UK | NN | — | | Town name, e.g. *General Luna*. |
| lgu_type | text | | NN | — | `'City'` or `'Municipality'` | Kind of local government unit. |
| island_group | text | | NN | — | `'Mainland'`, `'Siargao'` or `'Bucas Grande'` | Where in the province the town is. |
| description | text | | null | — | | Short description shown on the map. |

### 2.2 `spot_categories`
Lookup table for kinds of tourist spot.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| spot_category_id | smallint | PK | NN | — | | Category identifier. |
| name | text | UK | NN | — | | Beach, Cave, Waterfall, Island, Lagoon & Cove, Viewpoint, Landmark, Lake & Spring. |

### 2.3 `tourist_spots`
Individual places tourists can visit.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| spot_id | integer | PK | NN | — | | Spot identifier. |
| municipality_id | smallint | FK → municipalities | NN | — | on update cascade | Town the spot is in. |
| spot_category_id | smallint | FK → spot_categories | NN | — | on update cascade | Kind of spot. |
| slug | text | UK | NN | — | | URL-friendly name, e.g. `sohoton-cove`. |
| name | text | | NN | — | | Display name. |
| description | text | | NN | — | | One-line summary. |
| long_description | text | | null | — | | Longer text for the spot popup. |
| image_url | text | | null | — | | Path to the main photo. |
| video_url | text | | null | — | | Path to the video clip. |
| latitude | numeric(8,5) | | null | — | between −90 and 90 | GPS latitude (map pin). |
| longitude | numeric(8,5) | | null | — | between −180 and 180 | GPS longitude (map pin). |

### 2.4 `package_categories`
Lookup table for kinds of tour package.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| package_category_id | smallint | PK | NN | — | | Category identifier. |
| name | text | UK | NN | — | | Island, Adventure, Nature, Land Tour, Multi-Day. |

### 2.5 `tour_packages`
Bookable tours.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| package_id | integer | PK | NN | — | | Package identifier. |
| package_category_id | smallint | FK → package_categories | NN | — | on update cascade | Kind of package. |
| slug | text | UK | NN | — | | URL-friendly name. |
| name | text | | NN | — | | Display name. |
| short_description | text | | NN | — | | Card summary. |
| description | text | | NN | — | | Full description. |
| price_per_person | numeric(10,2) | | NN | — | > 0 | Price in PHP per guest, before VAT. |
| duration_label | text | | NN | — | | e.g. *Full Day*, *3 Days / 2 Nights*. |
| min_guests | smallint | | NN | — | ≥ 1 | Minimum guests per booking. |
| max_guests | smallint | | NN | — | ≥ min_guests | Maximum guests per booking. |
| emoji | text | | null | — | | Icon shown on the card. |
| image_url | text | | null | — | | Card photo. |
| accent_color | text | | NN | `'#2e9e4f'` | | Card theme colour. |
| accent_color_dark | text | | NN | `'#1a5e30'` | | Card theme colour (dark). |
| is_active | boolean | | NN | `true` | | Only active packages can be booked. |

### 2.6 `package_spots` (junction)
Which spots a package visits, in order.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| package_id | integer | PK, FK → tour_packages | NN | — | on delete cascade | The package. |
| spot_id | integer | PK, FK → tourist_spots | NN | — | on delete restrict | A spot it visits. |
| stop_order | smallint | | NN | — | ≥ 1; unique per package | Position of the stop in the itinerary. |

### 2.7 `inclusions`
Lookup table of things a package can include.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| inclusion_id | smallint | PK | NN | — | | Inclusion identifier. |
| name | text | UK | NN | — | | e.g. Boat transfers, Tour guide, Lunch. |

### 2.8 `package_inclusions` (junction)
What each package includes.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| package_id | integer | PK, FK → tour_packages | NN | — | on delete cascade | The package. |
| inclusion_id | smallint | PK, FK → inclusions | NN | — | on delete restrict | An item it includes. |

### 2.9 `profiles`
App-specific data for each registered user. Email and password are stored by Supabase Auth in `auth.users`, not here.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| user_id | uuid | PK, FK → auth.users | NN | — | on delete cascade | The Supabase Auth user. |
| full_name | text | | NN | — | not blank | Name entered at sign-up. |
| created_at | timestamptz | | NN | `now()` | | When the profile was created. |

### 2.10 `bookings`
A user's reservation of a tour package.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| booking_id | bigint | PK | NN | identity | generated always | Booking identifier. |
| user_id | uuid | FK → profiles | NN | — | on delete cascade | Who booked. Set by the server from the login session. |
| package_id | integer | FK → tour_packages | NN | — | on delete restrict | Package booked. |
| tour_date | date | | NN | — | not in the past | Date of the tour. |
| num_guests | smallint | | NN | — | ≥ 1, within package min/max | Number of guests. |
| total_paid | numeric(12,2) | | NN | — | ≥ 0 | Amount charged: price × guests × 1.12 (12% VAT), computed by the server at booking time. |
| ref_code | text | UK | NN | — | | Reference code, e.g. `SDN-1A2B3C4D`. |
| booked_at | timestamptz | | NN | `now()` | | When the booking was made. |

### 2.11 `ratings`
A user's star rating for a completed booking.

| Column | Data type | Key | Null | Default | Constraints | Description |
| --- | --- | --- | --- | --- | --- | --- |
| booking_id | bigint | PK, FK → bookings | NN | — | on delete cascade | The booking being rated (one rating per booking). |
| stars | smallint | | NN | — | 1 – 5 | Star rating. |
| review | text | | null | — | | Optional written review. |
| rated_at | timestamptz | | NN | `now()` | | When the rating was last saved. |

### 2.12 View `package_rating_stats`
Computed on every query; stores nothing.

| Column | Data type | Description |
| --- | --- | --- |
| package_id | integer | The package. |
| rating_count | integer | Number of ratings across all users. |
| avg_stars | numeric | Average stars, 2 decimals. |

---

## 3. Triggers (business rules enforced by the database)

| Trigger | Table / event | What it does |
| --- | --- | --- |
| `on_auth_user_created` | `auth.users` after insert | Creates the user's `profiles` row from the sign-up name. |
| `bookings_prepare` | `bookings` before insert | Checks the package is active, the guest count is allowed and the date isn't past; sets `user_id`, `total_paid`, `ref_code` and `booked_at` so the browser can't tamper with them. |
| `ratings_touch` | `ratings` before insert/update | Sets `rated_at` to the current time. |

## 4. Row Level Security (who can see/change what)

| Table | Anyone | Signed-in user |
| --- | --- | --- |
| municipalities, spot_categories, tourist_spots, package_categories, tour_packages, package_spots, inclusions, package_inclusions | read | read |
| profiles | — | read/update **own** profile |
| bookings | — | read and create **own**; cancel own only if the tour date hasn't passed |
| ratings | — | read **own**; create/update only for own bookings whose tour date has passed |
| package_rating_stats (view) | read | read |
