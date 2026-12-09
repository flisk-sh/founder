-- Migrate stored 'Put your web page online' jobs from kind 'engineering' to 'publish' (#104).
-- Idempotent: safe to run multiple times.
UPDATE work_items
SET kind = 'publish'
WHERE kind = 'engineering'
  AND title = 'Put your web page online';
