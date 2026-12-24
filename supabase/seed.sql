-- The café from the demo, with next week planned. Open #/join/marta-first-link once to become Marta, who runs it.
-- Change that code before you use this anywhere public.
with s as (insert into shops (name) values ('Copper Kettle') returning id),
p as (insert into people (shop_id, code, name, yarn, boss, place) select s.id, v.* from s, (values
  ('marta', 'Marta', '#4e9c8b', true, 0), ('nora', 'Nora', '#e2a51f', false, 1), ('ivo', 'Ivo', '#c5472c', false, 2),
  ('june', 'June', '#e9a3ad', false, 3), ('bash', 'Bash', '#3d6fa8', false, 4), ('wren', 'Wren', '#efe6d2', false, 5)) v returning shop_id, code),
l as (insert into links select fingerprint('marta-first-link'), shop_id, code from p where code = 'marta')
insert into shifts (id, shop_id, day, starts, ends, who)
select gen_random_uuid(), s.id, date_trunc('week', now())::date + 7 + v.d, v.a * 60, v.b * 60, v.who from s, (values
  (0, 7, 13, 'nora'), (0, 8, 14, 'ivo'), (0, 13, 19, 'june'), (0, 14, 20, 'marta'), (1, 7, 13, 'nora'), (1, 10, 16, 'wren'), (1, 13, 19, 'bash'),
  (2, 7, 14, 'june'), (2, 8, 13, 'nora'), (2, 13, 19, 'ivo'), (2, 14, 20, null), (3, 7, 13, 'bash'), (3, 9, 15, 'june'), (3, 13, 19, 'wren'),
  (4, 7, 13, 'nora'), (4, 8, 15, 'ivo'), (4, 13, 20, 'june'), (4, 15, 20, 'bash'), (5, 8, 14, 'ivo'), (5, 8, 15, 'nora'), (5, 14, 20, 'wren'), (5, 15, 20, 'june'),
  (6, 9, 15, 'bash'), (6, 10, 16, 'marta')) v (d, a, b, who);
