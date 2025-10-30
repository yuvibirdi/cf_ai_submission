-- D1 schema and seed for trips and preferences
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  city TEXT,
  start_date TEXT,
  end_date TEXT,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id TEXT PRIMARY KEY,
  likes TEXT,
  dislikes TEXT,
  budget TEXT
);

-- Example seed
INSERT OR IGNORE INTO trips (id, user_id, city, start_date, end_date, notes) VALUES
  ('demo-trip-1', 'demo-user', 'New York', '2025-11-10', '2025-11-13', 'Museums and pizza crawl');

