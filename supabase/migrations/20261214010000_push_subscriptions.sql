-- Web push: one row per device a person turned alerts on for. The endpoint is
-- the push service's URL for that browser, so it identifies the device; signing
-- in as someone else on the same device moves the row to them.
create table push_subscriptions (
  endpoint   text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  staff_id   uuid not null references staff (id) on delete cascade,
  p256dh     text not null check (char_length(p256dh) between 1 and 200),
  auth       text not null check (char_length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);

create index push_subscriptions_staff_idx on push_subscriptions (staff_id);

alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from anon, authenticated;
