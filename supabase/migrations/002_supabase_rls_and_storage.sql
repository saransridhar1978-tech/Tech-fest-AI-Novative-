-- ============================================================
-- AI ARENA - Supabase Row Level Security (RLS) & Storage Setup
-- Run this in Supabase SQL Editor after 001_initial_schema.sql
-- ============================================================

-- Create storage buckets for reference assets and team submissions
INSERT INTO storage.buckets (id, name, public)
VALUES ('reference-assets', 'reference-assets', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('submissions', 'submissions', false)
ON CONFLICT (id) DO NOTHING;

-- Enable RLS on all core tables
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE round_instructions ENABLE ROW LEVEL SECURITY;
ALTER TABLE reference_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE timers ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE riddle_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE riddles ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboards ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_settings ENABLE ROW LEVEL SECURITY;

-- Note: Next.js API routes connect using the server-side DATABASE_URL / service_role key
-- and enforce fine-grained RBAC + Team ownership in server middleware.
-- Deny anonymous direct client table access by default (no anon SELECT policies on sensitive tables).

DROP POLICY IF EXISTS "Public read event_settings" ON event_settings;
CREATE POLICY "Public read event_settings"
  ON event_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read rounds metadata" ON rounds;
CREATE POLICY "Public read rounds metadata"
  ON rounds FOR SELECT
  TO anon, authenticated
  USING (true);

-- Riddles table intentionally has NO public read policy so correct_answer is never leaked.
