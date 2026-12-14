-- Notifications are read from event_activity (see lib/notifications.ts). Each
-- person only needs to remember when they last opened the list: anything newer
-- is unread. Existing staff start "caught up" so the first deploy isn't a flood.
alter table staff add column notifications_seen_at timestamptz not null default now();

-- The list reads the last two weeks of activity across all events.
create index event_activity_created_idx on event_activity (created_at desc);
