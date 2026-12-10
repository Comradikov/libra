CREATE TABLE users (
 id serial PRIMARY KEY, email text UNIQUE NOT NULL, name text NOT NULL,
 role text NOT NULL CHECK (role IN ('teacher','student')), password text
);
CREATE TABLE sessions (
 token text PRIMARY KEY, user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
 expires timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE courses (
 id serial PRIMARY KEY, owner_id integer NOT NULL REFERENCES users,
 title text NOT NULL, subject text NOT NULL, description text NOT NULL DEFAULT '',
 kind text NOT NULL CHECK (kind IN ('course','collection')), public boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX courses_owner ON courses(owner_id);
CREATE TABLE units (
 id serial PRIMARY KEY, course_id integer NOT NULL REFERENCES courses ON DELETE CASCADE,
 parent_id integer REFERENCES units ON DELETE CASCADE, title text NOT NULL
);
CREATE INDEX units_course ON units(course_id);
CREATE TABLE members (
 course_id integer NOT NULL REFERENCES courses ON DELETE CASCADE,
 user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
 PRIMARY KEY(course_id,user_id)
);
CREATE INDEX members_user ON members(user_id);
CREATE TABLE materials (
 id serial PRIMARY KEY, course_id integer NOT NULL REFERENCES courses ON DELETE CASCADE,
 unit_id integer REFERENCES units ON DELETE SET NULL, name text NOT NULL, ext text NOT NULL,
 storage_key text UNIQUE NOT NULL, size bigint NOT NULL, visible boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX materials_course ON materials(course_id);
CREATE TABLE share_links (
 token text PRIMARY KEY, code text UNIQUE NOT NULL, course_id integer NOT NULL REFERENCES courses ON DELETE CASCADE,
 material_id integer REFERENCES materials ON DELETE CASCADE, scope text NOT NULL CHECK(scope IN ('open','members')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX links_course ON share_links(course_id);
CREATE TABLE discarded_files (storage_key text PRIMARY KEY);
CREATE FUNCTION queue_removed_file() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO discarded_files VALUES(OLD.storage_key) ON CONFLICT DO NOTHING; RETURN OLD; END $$;
CREATE TRIGGER material_removed AFTER DELETE ON materials FOR EACH ROW EXECUTE FUNCTION queue_removed_file();
CREATE TABLE bootstrap (name text PRIMARY KEY);
