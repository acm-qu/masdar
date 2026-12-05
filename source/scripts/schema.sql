-- PostgreSQL 9.6-safe schema (no identity columns, no gen_random_uuid).
-- Ids are 24-hex strings so the API keeps the `_id` shape the frontend expects.

CREATE TABLE IF NOT EXISTS courses (
  id          text PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  course_code text NOT NULL,
  course_name text NOT NULL,
  college     text,
  department  text,
  semester    text,
  professor   text,
  description text,
  status      text NOT NULL DEFAULT 'pending'
);

-- "CMPS 151" and "CMPS151" are the same course.
CREATE UNIQUE INDEX IF NOT EXISTS courses_code_norm ON courses (upper(replace(course_code, ' ', '')));

CREATE TABLE IF NOT EXISTS resources (
  id          text PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  course_code text NOT NULL,
  title       text NOT NULL,
  type        text NOT NULL,
  description text,
  year        integer,
  semester    text,
  file_url    text NOT NULL,
  file_name   text,
  file_size   integer,
  upload_date timestamptz NOT NULL DEFAULT now(),
  downloads   integer NOT NULL DEFAULT 0,
  tags        text[] NOT NULL DEFAULT '{}',
  status      text NOT NULL DEFAULT 'pending'
);

CREATE INDEX IF NOT EXISTS resources_code_norm ON resources (upper(replace(course_code, ' ', '')));
CREATE INDEX IF NOT EXISTS resources_status ON resources (status);

-- Helpful counter (anonymous; the device remembers its own vote).
ALTER TABLE resources ADD COLUMN IF NOT EXISTS helpful integer NOT NULL DEFAULT 0;

-- Problems reported on a file by anyone, reviewed in the admin console.
CREATE TABLE IF NOT EXISTS reports (
  id          text PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  resource_id text NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  reason      text NOT NULL,
  note        text,
  status      text NOT NULL DEFAULT 'open',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_status ON reports (status, created_at);

-- When a course was requested, so the review queue can show the oldest first.
ALTER TABLE courses ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Why moderators declined something. The item itself is deleted; this keeps the reason for other
-- moderators (and, later, for the contributor's email answer).
CREATE TABLE IF NOT EXISTS declines (
  id          text PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  kind        text NOT NULL,            -- 'file' | 'course'
  course_code text,
  title       text,
  reason      text NOT NULL,
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS declines_created ON declines (created_at);

-- One helpful vote per device and file. ip_hash (a keyed hash, never the address) caps how many
-- votes one network can give a file, so a script can't inflate it without limit.
CREATE TABLE IF NOT EXISTS helpful_votes (
  resource_id text NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  device      text NOT NULL,
  ip_hash     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_id, device)
);
CREATE INDEX IF NOT EXISTS helpful_votes_ip ON helpful_votes (resource_id, ip_hash);
