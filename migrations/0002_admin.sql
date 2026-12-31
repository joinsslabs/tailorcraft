-- Site-wide settings changed by an admin: theme and maintenance mode.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- People the owner has invited to help manage the site. The owner is set in wrangler.jsonc.
CREATE TABLE admins (
  email TEXT PRIMARY KEY,
  invited_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  actor TEXT,
  detail TEXT NOT NULL,
  location TEXT
);
CREATE INDEX audit_kind ON audit_log (kind, id);
