-- Pilot setup template. Run in the Supabase SQL editor AFTER creating the logins
-- (Authentication → Users → "Add user"), then paste each user's UUID below.
-- Use nicknames only for people (no full names, birth dates or diagnoses).

with f as (
  insert into public.facilities (name) values ('（施設名）') returning id
)
insert into public.profiles (id, facility_id, role, display_name)
select u.id::uuid, f.id, u.role, u.name
from f, (values
  ('00000000-0000-0000-0000-000000000001', 'admin',  '管理者'),
  ('00000000-0000-0000-0000-000000000002', 'staff',  '職員A'),
  ('00000000-0000-0000-0000-000000000003', 'parent', '保護者（Aさん）')
) as u(id, role, name);

-- People and parent links (replace UUIDs)
insert into public.people (facility_id, display_name)
select facility_id, 'Aさん' from public.profiles
where id = '00000000-0000-0000-0000-000000000001';

insert into public.person_guardians (person_id, profile_id)
select p.id, '00000000-0000-0000-0000-000000000003'
from public.people p where p.display_name = 'Aさん';
