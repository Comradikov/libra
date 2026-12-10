-- Keep legacy metadata for existing installations. New courses need only a title.
ALTER TABLE courses ALTER COLUMN subject DROP NOT NULL;
ALTER TABLE courses ADD COLUMN listed boolean NOT NULL DEFAULT true;
ALTER TABLE courses ADD COLUMN upload_folder boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX courses_upload_folder ON courses(owner_id) WHERE upload_folder;

-- Remove built-in examples from the catalogue while keeping saved links valid.
UPDATE courses SET listed=false
WHERE owner_id IN (SELECT id FROM users WHERE email='library@egelinavi.invalid' AND password IS NULL);
