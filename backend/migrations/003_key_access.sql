CREATE TABLE teacher_identity (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    user_id integer NOT NULL UNIQUE REFERENCES users
);
ALTER TABLE sessions ADD COLUMN verified boolean NOT NULL DEFAULT false;

CREATE TABLE teacher_entries (
    token text PRIMARY KEY,
    expires timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

CREATE TABLE library_keys (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id integer NOT NULL REFERENCES users,
    code_hash text UNIQUE NOT NULL,
    label text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    redeem_until timestamptz NOT NULL DEFAULT now() + interval '24 hours',
    student_id integer UNIQUE REFERENCES users,
    activated_at timestamptz,
    access_until timestamptz,
    revoked_at timestamptz
);
CREATE INDEX library_keys_owner ON library_keys(owner_id, id DESC);

CREATE TABLE auth_attempts (
    bucket text PRIMARY KEY,
    failures integer NOT NULL DEFAULT 0,
    expires timestamptz NOT NULL
);
ALTER TABLE share_links ALTER COLUMN code DROP NOT NULL;
