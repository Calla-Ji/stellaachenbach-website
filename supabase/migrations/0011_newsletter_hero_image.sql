-- A dedicated hero image, always rendered first in the email — distinct
-- from an image inserted into the body content, so "lead with a visual"
-- doesn't depend on remembering to insert one at the top of the editor.
alter table newsletter_sends add column if not exists hero_image_url text;
