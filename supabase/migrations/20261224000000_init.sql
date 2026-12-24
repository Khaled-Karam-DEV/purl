-- Purl. Nobody writes to a table directly: every change goes through a function below. That nobody is ever in two
-- places at once is held by a constraint, so a mistake in a function can't break it either.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  opens integer not null default 420, closes integer not null default 1200,
  zone text not null default 'Europe/London',
  check (opens >= 0 and closes <= 1440 and opens < closes)
);
create table people (
  shop_id uuid not null references shops on delete cascade,
  code text not null check (code ~ '^[a-z0-9-]{1,30}$'),
  name text not null check (length(btrim(name)) between 1 and 40),
  yarn text not null check (yarn ~ '^#[0-9a-f]{6}$'),
  boss boolean not null default false,
  place integer not null default 0,
  primary key (shop_id, code)
);
create table shifts (
  id uuid primary key,
  shop_id uuid not null references shops on delete cascade,
  day date not null,
  starts integer not null, ends integer not null,
  who text,
  span int4range generated always as (int4range((day - date '2020-01-01') * 1440 + starts, (day - date '2020-01-01') * 1440 + ends)) stored,
  check (starts >= 0 and ends <= 1440 and ends - starts >= 30),
  foreign key (shop_id, who) references people (shop_id, code),
  constraint one_place_at_a_time exclude using gist (shop_id with =, who with =, span with &&) where (who is not null)
);
create index on shifts (shop_id, day);
create table members (
  user_id uuid primary key references auth.users on delete cascade,
  shop_id uuid not null, person text not null,
  unique (shop_id, person), -- one phone each
  foreign key (shop_id, person) references people (shop_id, code) on delete cascade
);
-- Only a fingerprint of each link is kept, so reading this table opens nothing.
create table links (
  hash text primary key,
  shop_id uuid not null, person text not null,
  foreign key (shop_id, person) references people (shop_id, code) on delete cascade
);

alter table shops enable row level security; alter table people enable row level security; alter table shifts enable row level security;
alter table members enable row level security; alter table links enable row level security;
revoke all on all tables in schema public from anon, authenticated;
grant select on shifts to authenticated; -- so the others hear about a change

create function me() returns people language sql stable security definer set search_path = '' as $$
  select p from public.members m join public.people p on p.shop_id = m.shop_id and p.code = m.person where m.user_id = (select auth.uid())
$$;
create policy ours on shifts for select to authenticated using (shop_id = ((select me())).shop_id);

create function must_be(boss boolean) returns people language plpgsql stable security definer set search_path = '' as $$
declare m public.people := public.me();
begin if m.code is null or (must_be.boss and not m.boss) then raise exception 'not-yours'; end if; return m; end $$;
-- A shift that has begun can't be changed any more.
create function in_time(shop uuid, day date, starts integer) returns void language plpgsql stable security definer set search_path = '' as $$
begin if (in_time.day + in_time.starts * interval '1 minute') at time zone (select zone from public.shops where id = shop) <= now() then raise exception 'past'; end if; end $$;
create function locked(shift uuid, shop uuid) returns shifts language plpgsql security definer set search_path = '' as $$
declare s public.shifts;
begin
  select * into s from public.shifts where id = shift and shop_id = shop for update;
  if s.id is null then raise exception 'gone'; end if;
  perform public.in_time(shop, s.day, s.starts);
  return s;
end $$;

create function drop_shift(shift uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.people := public.must_be(false); s public.shifts := public.locked(shift, m.shop_id);
begin
  if s.who is null then return; end if; -- the same tap, sent twice
  if s.who <> m.code then raise exception 'not-yours'; end if;
  update public.shifts set who = null where id = s.id;
end $$;
create function take_shift(shift uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.people := public.must_be(false); s public.shifts := public.locked(shift, m.shop_id);
begin
  if s.who = m.code then return; end if;
  if s.who is not null then raise exception 'taken'; end if;
  update public.shifts set who = m.code where id = s.id;
exception when exclusion_violation then raise exception 'busy'; end $$;
-- `was` is who had it when the planner opened it, so saving an old form can't undo someone's yes.
create function put_shift(shift uuid, on_day date, starts integer, ends integer, who text, was text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.people := public.must_be(true); s public.shifts;
begin
  perform public.in_time(m.shop_id, on_day, put_shift.starts);
  if exists (select from public.shifts x where x.id = shift) then
    s := public.locked(shift, m.shop_id);
    if (s.day, s.starts, s.ends, s.who) is not distinct from (on_day, put_shift.starts, put_shift.ends, put_shift.who) then return; end if; -- the same tap, sent twice
    if s.who is distinct from was then raise exception 'moved'; end if;
    update public.shifts x set day = on_day, starts = put_shift.starts, ends = put_shift.ends, who = put_shift.who where x.id = s.id;
  else
    insert into public.shifts (id, shop_id, day, starts, ends, who) values (shift, m.shop_id, on_day, put_shift.starts, put_shift.ends, put_shift.who);
  end if;
exception when exclusion_violation then raise exception 'busy'; when foreign_key_violation then raise exception 'gone'; when check_violation then raise exception 'unknown'; end $$;
create function remove_shift(shift uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.people := public.must_be(true); s public.shifts := public.locked(shift, m.shop_id);
begin delete from public.shifts where id = s.id; end $$;

create function my_week(from_day date, to_day date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.people := public.me();
begin
  if m.code is null then return null; end if;
  return (select jsonb_build_object('me', m.code,
    'shop', jsonb_build_object('name', s.name, 'opens', s.opens, 'closes', s.closes, 'zone', s.zone,
      'people', (select jsonb_agg(jsonb_build_object('id', p.code, 'name', p.name, 'yarn', p.yarn, 'boss', p.boss) order by p.place, p.code) from public.people p where p.shop_id = s.id)),
    'shifts', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'from', x.starts, 'to', x.ends, 'who', x.who) order by x.day, x.starts, x.ends, x.id)
      from public.shifts x where x.shop_id = s.id and x.day >= from_day and x.day < least(to_day, from_day + 31)), '[]'))
    from public.shops s where s.id = m.shop_id);
end $$;

create function fingerprint(code text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(code, 'UTF8')), 'hex') $$;
-- A new link for someone. The phone that had the old one stops working. One for yourself is a spare, to keep for a
-- lost phone: it switches nothing off until it's used.
create function make_link(for_person text) returns text language plpgsql security definer set search_path = '' as $$
declare m public.people := public.must_be(true); code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from public.links l where l.shop_id = m.shop_id and l.person = for_person;
  delete from public.members x where x.shop_id = m.shop_id and x.person = for_person and for_person <> m.code;
  insert into public.links values (public.fingerprint(code), m.shop_id, for_person);
  return code;
exception when foreign_key_violation then raise exception 'gone'; end $$;
create function join_shop(code text) returns void language plpgsql security definer set search_path = '' as $$
declare l public.links;
begin
  if auth.uid() is null then raise exception 'not-yours'; end if;
  -- Whoever runs the café would hand it away by opening someone else's link. The link stays good for that person.
  if (public.me()).boss then raise exception 'boss'; end if;
  delete from public.links where hash = public.fingerprint(join_shop.code) returning * into l;
  if l.hash is null then raise exception 'not-yours'; end if;
  delete from public.members x where x.shop_id = l.shop_id and x.person = l.person and x.user_id <> auth.uid(); -- the lost phone
  insert into public.members values (auth.uid(), l.shop_id, l.person) on conflict (user_id) do update set shop_id = excluded.shop_id, person = excluded.person;
end $$;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function me, drop_shift, take_shift, put_shift, remove_shift, my_week, make_link, join_shop to authenticated;
alter publication supabase_realtime add table shifts;
