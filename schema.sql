-- =====================================================================
--  สนามคะแนน · ฐานข้อมูล Supabase
--  วิธีใช้: Supabase Dashboard > SQL Editor > New query > วางไฟล์นี้ทั้งหมด > Run
--  รันซ้ำได้ ข้อมูลผู้เล่นเดิมไม่หาย (ข้อมูลสัตว์/อาวุธ/ราคาจะถูกอัปเดตตามไฟล์นี้)
--
--  หลักความปลอดภัย:
--   * นักเรียนเข้าถึงตารางโดยตรงไม่ได้เลย (ปิดสิทธิ์ทั้งหมด) ทำได้เฉพาะเรียกฟังก์ชันด้านล่าง
--   * ทุกการเปลี่ยนคะแนนเกิดในฟังก์ชันฝั่งเซิร์ฟเวอร์ ตามกติกาเกม ไม่เชื่อค่าจากเบราว์เซอร์
--   * สมัครสมาชิกต้องมีรหัสห้อง (ครูเป็นคนตั้ง) ผู้ไม่มีรหัสสมัครไม่ได้
--   * ในเว็บใช้เฉพาะ anon key เท่านั้น ห้ามนำ service_role key ไปใส่ในเว็บ
-- =====================================================================

-- ---------- ตารางหลัก ----------
create table if not exists public.settings (
  key   text primary key,
  value text not null default ''
);
alter table public.settings enable row level security;   -- ไม่มี policy = ไม่มีใครอ่านตรงได้

create table if not exists public.game_rarity (
  key text primary key, name text not null, weight int not null check (weight >= 0), sort int not null
);
create table if not exists public.game_animals (
  key text primary key,
  rarity text not null references public.game_rarity(key),
  name text not null, descr text not null, fx text not null,
  n int not null default 0, needs_target boolean not null default false
);
create table if not exists public.game_weapons (
  key text primary key, name text not null, descr text not null,
  price int not null check (price >= 0), need int not null default 0
);
create table if not exists public.shop_items (
  key text primary key, name text not null, descr text not null, price int not null check (price >= 0)
);

create table if not exists public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  name text not null,
  is_teacher boolean not null default false,
  points int not null default 0 check (points >= 0),
  boxes  int not null default 0 check (boxes  >= 0),
  shield int not null default 0 check (shield >= 0),
  prank  int not null default 0 check (prank  >= 0),
  mirror int not null default 0 check (mirror >= 0),
  gifts  int not null default 0 check (gifts  >= 0),
  animal text not null default '',
  weapon text not null default '',
  last_checkin date,
  checkin_fails int not null default 0,
  checkin_fail_day date,
  created_at timestamptz not null default now()
);
alter table public.players enable row level security;     -- ไม่มี policy: อ่านผ่านฟังก์ชันเท่านั้น

create table if not exists public.game_log (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  text text not null
);
alter table public.game_log enable row level security;

-- ข้อมูลอ้างอิง (ชื่อสัตว์ ราคา) ให้คนที่ล็อกอินแล้วอ่านได้อย่างเดียว
alter table public.game_rarity  enable row level security;
alter table public.game_animals enable row level security;
alter table public.game_weapons enable row level security;
alter table public.shop_items   enable row level security;
drop policy if exists ref_read on public.game_rarity;
drop policy if exists ref_read on public.game_animals;
drop policy if exists ref_read on public.game_weapons;
drop policy if exists ref_read on public.shop_items;
create policy ref_read on public.game_rarity  for select to authenticated using (true);
create policy ref_read on public.game_animals for select to authenticated using (true);
create policy ref_read on public.game_weapons for select to authenticated using (true);
create policy ref_read on public.shop_items   for select to authenticated using (true);

-- รหัสห้อง (สุ่มให้ครั้งแรก ครูเปลี่ยนได้ในแอป) และรหัสเช็กชื่อ (ว่าง = ปิดเช็กชื่อ)
insert into public.settings(key, value) values
  ('join_code',    upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8))),
  ('checkin_code', ''),
  ('last_animal',  '')
on conflict (key) do nothing;


-- ===== รหัสการบ้าน: ครูสร้างรหัสต่อใบงาน นักเรียนกรอกเพื่อรับคะแนน+กล่อง คนละครั้งต่อรหัส =====
alter table public.players add column if not exists hw_fails int not null default 0;
alter table public.players add column if not exists hw_fail_day date;

-- ===== เลเวล 1–99: XP นับเฉพาะคะแนนที่ได้จากครู/เช็กชื่อ/รหัสการบ้าน (ไม่นับของที่ขโมยหรือได้จากเพื่อน และไม่ลดเมื่อซื้อของ) =====
alter table public.players add column if not exists xp int not null default 0 check (xp >= 0);
insert into public.settings(key, value) values ('level99_xp', '1500') on conflict (key) do nothing;
-- ครั้งเดียว: ให้ผู้เล่นที่มีอยู่แล้วเริ่มต้น XP เท่ากับคะแนนปัจจุบัน (ไม่แจกรางวัลย้อนหลัง)
do $$ begin
  if not exists (select 1 from public.settings where key = 'xp_backfilled') then
    update public.players set xp = points where not is_teacher;
    insert into public.settings(key, value) values ('xp_backfilled', '1');
  end if;
end $$;

create table if not exists public.homework_codes (
  id bigint generated always as identity primary key,
  code text not null unique,                       -- เก็บเป็นตัวพิมพ์ใหญ่
  title text not null,
  pts int not null default 3 check (pts between 1 and 20),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.homework_claims (
  code_id bigint not null references public.homework_codes(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  ts timestamptz not null default now(),
  primary key (code_id, player_id)
);
alter table public.homework_codes  enable row level security;   -- ไม่มี policy: เข้าถึงผ่านฟังก์ชันเท่านั้น
alter table public.homework_claims enable row level security;


-- ===== ข้อมูลเริ่มต้น (สร้างจากชุดสัตว์ 41 ตัว และอาวุธ 7 ชิ้น) =====

insert into public.game_rarity(key,name,weight,sort) values
  ('common','ธรรมดา',55,1),
  ('rare','หายาก',28,2),
  ('epic','มหัศจรรย์',12,3),
  ('legend','ตำนาน',4,4),
  ('god','เทพเจ้า',1,5)
on conflict (key) do update set name=excluded.name, weight=excluded.weight, sort=excluded.sort;

insert into public.game_animals(key,rarity,name,descr,fx,n,needs_target) values
  ('mouse','common','🐭 หนู','ได้ +1 คะแนน','gain',1,false),
  ('frog','common','🐸 กบ','ได้ +1 คะแนน','gain',1,false),
  ('chicken','common','🐔 ไก่','ได้ +1 คะแนน','gain',1,false),
  ('duck','common','🦆 เป็ด','ได้ +1 คะแนน','gain',1,false),
  ('crab','common','🦀 ปู','ได้ +1 คะแนน','gain',1,false),
  ('goldfish','common','🐟 ปลาทอง','ได้ +1 คะแนน','gain',1,false),
  ('cat','common','🐱 แมว','ได้ +2 คะแนน','gain',2,false),
  ('dog','common','🐶 สุนัข','ได้ +2 คะแนน','gain',2,false),
  ('rabbit','common','🐰 กระต่าย','ได้ +2 คะแนน','gain',2,false),
  ('pig','common','🐷 หมู','ได้ +2 คะแนน','gain',2,false),
  ('cow','common','🐮 วัว','ได้ +2 คะแนน','gain',2,false),
  ('goat','common','🐐 แพะ','ได้ +2 คะแนน','gain',2,false),
  ('sparrow','common','🐦 นกกระจอก','ได้ +2 คะแนน','gain',2,false),
  ('turtle','common','🐢 เต่า','ได้ +3 คะแนน','gain',3,false),
  ('horse','common','🐴 ม้า','ได้ +3 คะแนน','gain',3,false),
  ('dolphin','common','🐬 โลมา','ได้ +3 คะแนน','gain',3,false),
  ('butterfly','common','🦋 ผีเสื้อ','ได้ +3 คะแนน','gain',3,false),
  ('deer','common','🦌 กวาง','ได้ +3 คะแนน','gain',3,false),
  ('parrot','common','🦜 นกแก้ว','ได้ +3 คะแนน','gain',3,false),
  ('elephantcub','common','🐘 ลูกช้าง','ได้ +3 คะแนน','gain',3,false),
  ('crow','rare','🐦‍⬛ อีกา','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 1 คะแนน (โล่กันได้)','steal',1,true),
  ('bat','rare','🦇 ค้างคาว','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 1 คะแนน (โล่กันได้)','steal',1,true),
  ('spider','rare','🕷️ แมงมุม','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 1 คะแนน (โล่กันได้)','steal',1,true),
  ('raccoon','rare','🦝 แรคคูน','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 2 คะแนน (โล่กันได้)','steal',2,true),
  ('fox','rare','🦊 จิ้งจอก','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 2 คะแนน (โล่กันได้)','steal',2,true),
  ('snake','rare','🐍 งู','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 2 คะแนน (โล่กันได้)','steal',2,true),
  ('hawk','rare','🦅 เหยี่ยว','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 2 คะแนน (โล่กันได้)','steal',2,true),
  ('wildcat','rare','🐈 แมวป่า','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 3 คะแนน (โล่กันได้)','steal',3,true),
  ('croc','rare','🐊 จระเข้','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 3 คะแนน (โล่กันได้)','steal',3,true),
  ('monkey','rare','🐵 ลิง','ขโมยคะแนนจากเพื่อน 1 คนที่เลือก สูงสุด 3 คะแนน (โล่กันได้)','steal',3,true),
  ('wolf','epic','🐺 หมาป่า','ขโมยคะแนนจากเพื่อนที่สุ่มได้ 3 คน คนละสูงสุด 2 คะแนน (โล่กันได้)','wolf',0,false),
  ('chameleon','epic','🦎 กิ้งก่า','คัดลอกสกิลของสัตว์ตัวล่าสุดที่ใครในห้องเพิ่งสุ่มได้ ถ้ายังไม่มีได้ +3','chameleon',0,false),
  ('owl','epic','🦉 นกฮูก','ตัวเอง +5 และได้โล่ 1 อัน','owl',0,false),
  ('octopus','epic','🐙 ปลาหมึก','แกล้งเพื่อนที่สุ่มได้ 2 คน ให้อดกล่องสุ่มครั้งถัดไป','octopus',0,false),
  ('panda','epic','🐼 แพนด้า','ตัวเอง +3 และแจก +2 ให้เพื่อนที่สุ่มได้ 3 คน','panda',0,false),
  ('dragon','legend','🐉 มังกรทองคำ','ตัวเอง +20 และเพื่อนทุกคนเสีย 3 คะแนน (โล่ไม่กัน คะแนนไม่ต่ำกว่า 0)','dragon',0,false),
  ('phoenix','legend','🔥 ฟีนิกซ์','ตัวเอง +10 แจก +3 ให้เพื่อนทุกคน และล้างสถานะโดนแกล้งของตัวเอง','phoenix',0,false),
  ('unicorn','legend','🦄 ยูนิคอร์น','ตัวเอง +10 และโล่ 2 อัน แล้วเลือกเพื่อน 1 คนให้ +10','unicorn',0,true),
  ('naga','god','🐲 พญานาค','ตัวเอง +25 และเพื่อนทุกคนได้ +5','naga',0,false),
  ('garuda','god','🦅 ครุฑ','ขโมย 10 จากอันดับ 1, 8 จากอันดับ 2, 5 จากอันดับ 3 (โล่กันได้) อันดับ 4 ถึง 10 เสียคนละ 2 ถ้าตัวเองอยู่ใน 10 อันดับแรกจะไม่โดนผลของตัวเอง','garuda',0,false),
  ('airavata','god','🐘 ช้างเอราวัณ','ตัวเอง +15 และได้โล่ 3 อัน','airavata',0,false)
on conflict (key) do update set rarity=excluded.rarity, name=excluded.name, descr=excluded.descr, fx=excluded.fx, n=excluded.n, needs_target=excluded.needs_target;

insert into public.game_weapons(key,name,descr,price,need) values
  ('sword','🗡️ ดาบไม้','ขโมย 2 คะแนนจากเพื่อน 1 คน (โล่กันได้)',4,1),
  ('bow','🏹 ธนูคู่','ขโมย 1 คะแนนจากเพื่อน 2 คนที่เลือก (โล่กันได้)',4,2),
  ('boomerang','🪃 บูมเมอแรง','ขโมย 3 คะแนนจากเพื่อน 1 คน ถ้าเขามีโล่ จะทะลุโล่ ทำลายโล่ และยังขโมยได้ 1 คะแนน',6,1),
  ('hook','🪝 ตะขอเกี่ยว','ขโมยโล่ 1 อันของเพื่อน 1 คนมาเป็นของตัวเอง',5,1),
  ('sling','🎯 หนังสติ๊ก','แกล้งเพื่อน 1 คนให้อดกล่องสุ่มครั้งถัดไป',5,1),
  ('glitter','💣 ระเบิดกลิตเตอร์','ขโมย 1 คะแนนจากเพื่อนที่สุ่มได้ 4 คน (โล่กันได้)',8,0),
  ('mirror','🪞 กระจกเงา','ตั้งป้องกันไว้ ถ้าโดนขโมยคะแนนครั้งถัดไป จะสะท้อนกลับ ให้คนขโมยเสียคะแนนให้เรา',6,0)
on conflict (key) do update set name=excluded.name, descr=excluded.descr, price=excluded.price, need=excluded.need;

insert into public.shop_items(key,name,descr,price) values
  ('box','กล่องสุ่มสัตว์','เพิ่มกล่องสุ่ม 1 กล่อง',5),
  ('shield','โล่','กันการขโมยได้ 1 ครั้ง ใช้เองอัตโนมัติ',5),
  ('gift','บัตรมอบคะแนน','มอบคะแนนของตัวเองให้เพื่อน สูงสุด 10',4)
on conflict (key) do update set name=excluded.name, descr=excluded.descr, price=excluded.price;


-- ---------- สมัครสมาชิก: ต้องมีรหัสห้อง แล้วสร้างแถวผู้เล่นให้อัตโนมัติ ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare jc text; supplied text; uname text;
begin
  select value into jc from public.settings where key = 'join_code';
  supplied := coalesce(new.raw_user_meta_data ->> 'join_code', '');
  if jc is null or jc = '' then
    raise exception 'ยังไม่เปิดรับสมัคร';
  end if;
  if upper(trim(supplied)) <> upper(jc) then
    raise exception 'รหัสห้องไม่ถูกต้อง';
  end if;
  uname := lower(split_part(new.email, '@', 1));
  insert into public.players(id, username, name)
  values (new.id, uname, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), uname), 40));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- ฟังก์ชันภายใน (ไม่เปิดให้เรียกจากเว็บ) ----------
create or replace function public._log(txt text) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  insert into public.game_log(text) values (txt);
  delete from public.game_log where id <= (select max(id) from public.game_log) - 500;
end $$;

create or replace function public._me_student() returns public.players
language plpgsql set search_path = public, pg_temp as $$
declare me public.players;
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  perform pg_advisory_xact_lock(7001);
  select * into me from public.players where id = auth.uid() for update;
  if not found then raise exception 'ไม่พบบัญชีผู้เล่น'; end if;
  if me.is_teacher then raise exception 'บัญชีครูไม่ได้เล่นเกม'; end if;
  return me;
end $$;

create or replace function public._require_teacher() returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  perform pg_advisory_xact_lock(7001);
  if not exists (select 1 from public.players where id = auth.uid() and is_teacher) then
    raise exception 'เฉพาะครูเท่านั้น';
  end if;
end $$;

create or replace function public._add(pid uuid, d int) returns int
language plpgsql set search_path = public, pg_temp as $$
declare old int; nw int;
begin
  select points into old from public.players where id = pid;
  nw := greatest(0, old + d);
  update public.players set points = nw where id = pid;
  return nw - old;
end $$;

create or replace function public._name(pid uuid) returns text
language sql stable set search_path = public, pg_temp as $$
  select coalesce((select name from public.players where id = pid), '?');
$$;

create or replace function public._names(ids uuid[]) returns text
language sql stable set search_path = public, pg_temp as $$
  select coalesce((select string_agg(name, ', ' order by name) from public.players where id = any(ids)), 'ไม่มีใคร');
$$;

create or replace function public._random_others(pid uuid, k int) returns uuid[]
language sql set search_path = public, pg_temp as $$
  select coalesce(array_agg(id), '{}'::uuid[]) from (
    select id from public.players where id <> pid and not is_teacher order by random() limit k) q;
$$;

-- ขโมยคะแนน: กระจกเงาสะท้อนก่อน แล้วโล่กัน  pierce = ทะลุโล่ (ทำลายโล่แล้วยังขโมยได้ pierce_amt)
create or replace function public._steal(thief uuid, victim uuid, n int,
    pierce boolean default false, pierce_amt int default 0, out how text, out amt int)
language plpgsql set search_path = public, pg_temp as $$
declare v public.players; tp int;
begin
  select * into v from public.players where id = victim;
  if v.mirror > 0 then
    update public.players set mirror = mirror - 1 where id = victim;
    select points into tp from public.players where id = thief;
    amt := least(n, tp);
    if amt > 0 then perform public._add(thief, -amt); perform public._add(victim, amt); end if;
    how := 'mirror'; return;
  end if;
  if v.shield > 0 then
    update public.players set shield = shield - 1 where id = victim;
    if not pierce or pierce_amt < 1 then how := 'shield'; amt := 0; return; end if;
    amt := least(n, pierce_amt, v.points);
    if amt > 0 then perform public._add(victim, -amt); perform public._add(thief, amt); end if;
    how := 'pierce'; return;
  end if;
  amt := least(n, v.points);
  if amt > 0 then perform public._add(victim, -amt); perform public._add(thief, amt); end if;
  how := 'ok';
end $$;

create or replace function public._steal_text(how text, amt int, victim uuid) returns text
language sql stable set search_path = public, pg_temp as $$
  select case how
    when 'shield' then 'ขโมยจาก ' || public._name(victim) || ' แต่โล่กันไว้ได้'
    when 'mirror' then 'ขโมยจาก ' || public._name(victim) || ' แต่ถูกกระจกเงาสะท้อน เสีย ' || amt || ' คะแนนให้ ' || public._name(victim)
    when 'pierce' then 'ทะลุโล่ของ ' || public._name(victim) || ' ขโมยได้ ' || amt || ' คะแนน'
    else 'ขโมย ' || amt || ' คะแนนจาก ' || public._name(victim) end;
$$;

create or replace function public._steal_many(thief uuid, victims uuid[], n int) returns text
language plpgsql set search_path = public, pg_temp as $$
declare v uuid; r record; got int := 0; bl int := 0; mi int := 0;
begin
  foreach v in array victims loop
    select * into r from public._steal(thief, v, n);
    if r.how = 'shield' then bl := bl + 1; elsif r.how = 'mirror' then mi := mi + 1; else got := got + r.amt; end if;
  end loop;
  return 'ขโมยรวม ' || got || ' คะแนน'
    || case when bl > 0 then ' (โล่กัน ' || bl || ' คน)' else '' end
    || case when mi > 0 then ' (ถูกสะท้อน ' || mi || ' คน)' else '' end;
end $$;

create or replace function public._effective_animal(k text) returns text
language plpgsql set search_path = public, pg_temp as $$
declare l text;
begin
  if k <> 'chameleon' then return k; end if;
  select value into l from public.settings where key = 'last_animal';
  if l is null or l = '' or l = 'chameleon' or not exists (select 1 from public.game_animals where key = l) then return ''; end if;
  return l;
end $$;

-- XP ที่ต้องมีเพื่อถึงเลเวล lv เมื่อกำหนดให้ XP รวมของเลเวล 99 = m (เลเวล 1 = 0)
create or replace function public._lvx(lv int, m int) returns int
language sql immutable set search_path = public, pg_temp as $$
  select case when lv <= 1 then 0
    else round((greatest(200, m) - 98) * power((least(lv, 99) - 1)::float8 / 98.0, 1.6))::int + (least(lv, 99) - 1) end;
$$;

create or replace function public._pace() returns int
language sql stable set search_path = public, pg_temp as $$
  select coalesce((select nullif(value, '')::int from public.settings where key = 'level99_xp'), 1500);
$$;

create or replace function public._level_xp(lv int) returns int
language sql stable set search_path = public, pg_temp as $$ select public._lvx(lv, public._pace()); $$;

create or replace function public._level_of(x int) returns int
language plpgsql stable set search_path = public, pg_temp as $$
declare m int := public._pace(); lo int := 1; hi int := 99; mid int;
begin
  x := greatest(0, coalesce(x, 0));
  while lo < hi loop
    mid := (lo + hi + 1) / 2;
    if x >= public._lvx(mid, m) then lo := mid; else hi := mid - 1; end if;
  end loop;
  return lo;
end $$;

-- เพิ่ม XP และแจกรางวัลเลเวล: ทุก 5 เลเวลได้กล่อง 1 ใบ, ทุก 10 เลเวลได้โล่ 1 อัน, ถึงเลเวล 99 ได้กล่องเพิ่ม 3 ใบ
create or replace function public._gain_xp(pid uuid, amt int) returns text
language plpgsql set search_path = public, pg_temp as $$
declare ox int; nx int; ol int; nl int; nb int; ns int; extra text := '';
begin
  if amt is null or amt <= 0 then return ''; end if;
  select xp into ox from public.players where id = pid;
  nx := ox + amt; ol := public._level_of(ox); nl := public._level_of(nx);
  nb := nl / 5 - ol / 5 + case when ol < 99 and nl >= 99 then 3 else 0 end;
  ns := nl / 10 - ol / 10;
  update public.players set xp = nx, boxes = boxes + nb, shield = shield + ns where id = pid;
  if nl = ol then return ''; end if;
  if nb > 0 then extra := extra || ' กล่อง +' || nb; end if;
  if ns > 0 then extra := extra || ' โล่ +' || ns; end if;
  return ' 🎉 เลื่อนเป็นเลเวล ' || nl || case when extra <> '' then ' (รางวัล:' || extra || ')' else '' end;
end $$;

create or replace function public._award(pid uuid, pts int, label text) returns text
language plpgsql set search_path = public, pg_temp as $$
declare p public.players; blocked boolean; lvl text;
begin
  select * into p from public.players where id = pid and not is_teacher;
  if not found then raise exception 'ไม่พบนักเรียน'; end if;
  blocked := p.prank > 0;
  update public.players set points = points + pts,
         boxes = boxes + case when blocked then 0 else 1 end,
         prank = case when blocked then prank - 1 else prank end
   where id = pid;
  lvl := public._gain_xp(pid, pts);
  return p.name || ' ได้ +' || pts || ' คะแนน (' || label || ')'
    || case when blocked then ' แต่โดนแกล้ง จึงอดกล่องสุ่มครั้งนี้' else '' end || lvl;
end $$;

-- ผลของสัตว์แต่ละตัว คืนข้อความสรุป
create or replace function public._apply_animal(pid uuid, eff text, tid uuid) returns text
language plpgsql set search_path = public, pg_temp as $$
declare a public.game_animals; r record; ids uuid[]; i int; amts int[] := array[10, 8, 5];
        got int := 0; bl int := 0; mi int := 0; lost int := 0; c int;
begin
  select * into a from public.game_animals where key = eff;
  if not found then raise exception 'ไม่พบสัตว์ตัวนี้'; end if;

  if a.fx = 'gain' then
    perform public._add(pid, a.n);
    return 'ใช้' || a.name || ' ได้ +' || a.n || ' คะแนน';

  elsif a.fx = 'steal' then
    select * into r from public._steal(pid, tid, a.n);
    return 'ใช้' || a.name || ' ' || public._steal_text(r.how, r.amt, tid);

  elsif a.fx = 'wolf' then
    ids := public._random_others(pid, 3);
    if cardinality(ids) = 0 then return 'ใช้' || a.name || ' แต่ยังไม่มีเพื่อนให้ขโมย'; end if;
    return 'ใช้' || a.name || ' สุ่มโดน ' || public._names(ids) || ' ' || public._steal_many(pid, ids, 2);

  elsif a.fx = 'owl' then
    perform public._add(pid, 5);
    update public.players set shield = shield + 1 where id = pid;
    return 'ใช้' || a.name || ' ได้ +5 คะแนนและโล่ 1 อัน';

  elsif a.fx = 'octopus' then
    ids := public._random_others(pid, 2);
    update public.players set prank = 1 where id = any(ids);
    return 'ใช้' || a.name || ' แกล้ง ' || public._names(ids) || ' ให้อดกล่องสุ่มครั้งถัดไป';

  elsif a.fx = 'panda' then
    perform public._add(pid, 3);
    ids := public._random_others(pid, 3);
    update public.players set points = points + 2 where id = any(ids);
    return 'ใช้' || a.name || ' ได้ +3 คะแนน และแจก +2 ให้ ' || public._names(ids);

  elsif a.fx = 'dragon' then
    perform public._add(pid, 20);
    update public.players set points = greatest(0, points - 3) where id <> pid and not is_teacher;
    return 'ใช้' || a.name || ' ได้ +20 คะแนน เพื่อนทุกคนเสีย 3 คะแนน';

  elsif a.fx = 'phoenix' then
    perform public._add(pid, 10);
    update public.players set points = points + 3 where id <> pid and not is_teacher;
    get diagnostics c = row_count;
    update public.players set prank = 0 where id = pid;
    return 'ใช้' || a.name || ' ได้ +10 คะแนน แจก +3 ให้เพื่อน ' || c || ' คน และล้างสถานะโดนแกล้ง';

  elsif a.fx = 'unicorn' then
    perform public._add(pid, 10);
    update public.players set shield = shield + 2 where id = pid;
    perform public._add(tid, 10);
    return 'ใช้' || a.name || ' ได้ +10 คะแนนและโล่ 2 อัน และให้ ' || public._name(tid) || ' +10 คะแนน';

  elsif a.fx = 'naga' then
    perform public._add(pid, 25);
    update public.players set points = points + 5 where id <> pid and not is_teacher;
    get diagnostics c = row_count;
    return 'ใช้' || a.name || ' ได้ +25 คะแนน และเพื่อนทุกคน (' || c || ' คน) ได้ +5';

  elsif a.fx = 'airavata' then
    perform public._add(pid, 15);
    update public.players set shield = shield + 3 where id = pid;
    return 'ใช้' || a.name || ' ได้ +15 คะแนนและโล่ 3 อัน';

  elsif a.fx = 'garuda' then
    select array_agg(id order by rn) into ids from (
      select id, row_number() over (order by points desc, name) rn from public.players where not is_teacher) q
     where rn <= 10;
    for i in 1 .. coalesce(cardinality(ids), 0) loop
      continue when ids[i] = pid;
      if i <= 3 then
        select * into r from public._steal(pid, ids[i], amts[i]);
        if r.how = 'shield' then bl := bl + 1; elsif r.how = 'mirror' then mi := mi + 1; else got := got + r.amt; end if;
      else
        lost := lost - public._add(ids[i], -2);
      end if;
    end loop;
    return 'ใช้' || a.name || ' ขโมยรวม ' || got || ' คะแนนจากอันดับ 1–3'
      || case when bl > 0 then ' (โล่กัน ' || bl || ' คน)' else '' end
      || case when mi > 0 then ' (ถูกสะท้อน ' || mi || ' คน)' else '' end
      || ' และอันดับ 4–10 เสียคนละ 2 (รวมเสีย ' || lost || ')';
  end if;
  return 'ใช้' || a.name;
end $$;

-- ---------- ฟังก์ชันที่เว็บเรียกได้ (นักเรียน) ----------
create or replace function public.get_me() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p public.players; today date := (now() at time zone 'Asia/Bangkok')::date; lv int;
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  select * into p from public.players where id = auth.uid();
  if not found then raise exception 'ไม่พบบัญชีผู้เล่น'; end if;
  lv := public._level_of(p.xp);
  return jsonb_build_object(
    'xp', p.xp, 'level', lv, 'xp_cur', public._level_xp(lv),
    'xp_next', case when lv >= 99 then null else public._level_xp(lv + 1) end,
    'id', p.id, 'username', p.username, 'name', p.name, 'is_teacher', p.is_teacher,
    'points', p.points, 'boxes', p.boxes, 'shield', p.shield, 'prank', p.prank, 'mirror', p.mirror,
    'gifts', p.gifts, 'animal', p.animal, 'weapon', p.weapon,
    'checked_in_today', coalesce(p.last_checkin = today, false),
    'rank', case when p.is_teacher then null
                 else (select 1 + count(*) from public.players q where not q.is_teacher and q.points > p.points) end,
    'players', (select count(*) from public.players where not is_teacher),
    'copy', case when p.animal = 'chameleon' then nullif(public._effective_animal('chameleon'), '') else null end);
end $$;

create or replace function public.get_leaderboard() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  return (
    with r as (
      select id, name, points, public._level_of(xp) lv,
             rank() over (order by points desc) rk,
             row_number() over (order by points desc, name) rn
        from public.players where not is_teacher)
    select jsonb_build_object(
      'top', coalesce((select jsonb_agg(jsonb_build_object('rank', rk, 'name', name, 'points', points, 'level', lv, 'me', id = auth.uid()) order by rn)
                         from r where rn <= 10), '[]'::jsonb),
      'me', (select jsonb_build_object('rank', rk, 'name', name, 'points', points, 'level', lv) from r where id = auth.uid()),
      'total', (select count(*) from r)));
end $$;

create or replace function public.get_classmates() returns table(id uuid, name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.name from public.players p
   where auth.uid() is not null and not p.is_teacher and p.id <> auth.uid() order by p.name;
$$;

create or replace function public.get_feed() returns table(ts timestamptz, text text)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.ts, l.text from public.game_log l where auth.uid() is not null order by l.id desc limit 25;
$$;

create or replace function public.checkin(code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.players; cc text; today date := (now() at time zone 'Asia/Bangkok')::date; msg text;
begin
  me := public._me_student();
  if me.last_checkin = today then raise exception 'เช็กชื่อวันนี้แล้ว'; end if;
  if me.checkin_fail_day = today and me.checkin_fails >= 5 then
    return jsonb_build_object('ok', false, 'msg', 'ใส่รหัสผิดเกินกำหนดของวันนี้ ให้ถามครู');
  end if;
  select value into cc from public.settings where key = 'checkin_code';
  if cc is null or cc = '' then raise exception 'ครูยังไม่เปิดเช็กชื่อ'; end if;
  if lower(trim(coalesce(code, ''))) <> lower(cc) then
    update public.players
       set checkin_fails = case when checkin_fail_day = today then checkin_fails + 1 else 1 end,
           checkin_fail_day = today
     where id = me.id;
    return jsonb_build_object('ok', false, 'msg', 'รหัสเช็กชื่อไม่ถูกต้อง');
  end if;
  update public.players set last_checkin = today, checkin_fails = 0 where id = me.id;
  msg := public._award(me.id, 3, 'เช็กชื่อ');
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

create or replace function public.buy_item(kind text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.players; p int; nm text; isw boolean; msg text;
begin
  me := public._me_student();
  select price, name, true into p, nm, isw from public.game_weapons where key = kind;
  if not found then
    select price, name, false into p, nm, isw from public.shop_items where key = kind;
    if not found then raise exception 'ไม่มีสินค้านี้'; end if;
  end if;
  if me.points < p then raise exception 'คะแนนไม่พอ'; end if;
  if isw then
    if exists (select 1 from public.game_weapons where key = me.weapon) then
      raise exception 'ถืออาวุธอยู่แล้ว ใช้ก่อนจึงซื้อชิ้นใหม่ได้';
    end if;
    update public.players set points = points - p, weapon = kind where id = me.id;
  elsif kind = 'box' then
    update public.players set points = points - p, boxes = boxes + 1 where id = me.id;
  elsif kind = 'shield' then
    update public.players set points = points - p, shield = shield + 1 where id = me.id;
  elsif kind = 'gift' then
    update public.players set points = points - p, gifts = gifts + 1 where id = me.id;
  else
    raise exception 'ไม่มีสินค้านี้';
  end if;
  msg := me.name || ' ซื้อ' || nm || ' (-' || p || ')';
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

create or replace function public.open_box() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.players; r double precision; rr record; rkey text; rname text; pick text; pname text; msg text;
begin
  me := public._me_student();
  if me.boxes < 1 then raise exception 'ไม่มีกล่องสุ่ม'; end if;
  if exists (select 1 from public.game_animals where key = me.animal) then raise exception 'ใช้สัตว์ที่ได้ก่อน'; end if;
  r := random() * (select sum(weight) from public.game_rarity);
  for rr in select * from public.game_rarity order by sort loop
    if r < rr.weight then rkey := rr.key; rname := rr.name; exit; end if;
    r := r - rr.weight;
  end loop;
  if rkey is null then select key, name into rkey, rname from public.game_rarity order by sort limit 1; end if;
  select key, name into pick, pname from public.game_animals where rarity = rkey order by random() limit 1;
  update public.players set boxes = boxes - 1, animal = pick where id = me.id;
  if pick <> 'chameleon' then
    insert into public.settings(key, value) values ('last_animal', pick)
      on conflict (key) do update set value = excluded.value;
  end if;
  msg := me.name || ' เปิดกล่องได้ ' || pname || ' (' || rname || ')';
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg, 'animal', pick);
end $$;

create or replace function public.use_animal(target uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.players; eff text; a public.game_animals; msg text; pre text := '';
begin
  me := public._me_student();
  if not exists (select 1 from public.game_animals where key = me.animal) then
    raise exception 'ยังไม่มีสัตว์ให้ใช้';
  end if;
  eff := public._effective_animal(me.animal);
  if eff = '' then
    perform public._add(me.id, 3);
    msg := 'ใช้กิ้งก่าแต่ยังไม่มีสัตว์ให้คัดลอก ได้ +3 คะแนน';
  else
    select * into a from public.game_animals where key = eff;
    if a.needs_target and (target is null or target = me.id
        or not exists (select 1 from public.players where id = target and not is_teacher)) then
      raise exception 'เลือกเพื่อนก่อน';
    end if;
    if me.animal = 'chameleon' then pre := 'กิ้งก่าคัดลอก' || a.name || ' '; end if;
    msg := pre || public._apply_animal(me.id, eff, target);
  end if;
  update public.players set animal = '' where id = me.id;
  msg := me.name || ' ' || msg;
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

create or replace function public.use_weapon(targets uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.players; w public.game_weapons; tg uuid[]; r record; msg text; v public.players;
begin
  me := public._me_student();
  select * into w from public.game_weapons where key = me.weapon;
  if not found then raise exception 'ยังไม่มีอาวุธ'; end if;
  select coalesce(array_agg(id order by ord), '{}'::uuid[]) into tg from (
    select t.id, min(t.ord) ord from unnest(coalesce(targets, '{}'::uuid[])) with ordinality t(id, ord)
      join public.players p on p.id = t.id
     where p.id <> me.id and not p.is_teacher group by t.id) q;
  if cardinality(tg) < w.need then raise exception 'เลือกเพื่อนก่อน'; end if;

  if w.key = 'sword' then
    select * into r from public._steal(me.id, tg[1], 2);
    msg := 'ใช้' || w.name || ' ' || public._steal_text(r.how, r.amt, tg[1]);
  elsif w.key = 'bow' then
    msg := 'ใช้' || w.name || ' กับ ' || public._names(tg[1:2]) || ' ' || public._steal_many(me.id, tg[1:2], 1);
  elsif w.key = 'boomerang' then
    select * into r from public._steal(me.id, tg[1], 3, true, 1);
    msg := 'ใช้' || w.name || ' ' || public._steal_text(r.how, r.amt, tg[1]);
  elsif w.key = 'hook' then
    select * into v from public.players where id = tg[1];
    if v.shield > 0 then
      update public.players set shield = shield - 1 where id = tg[1];
      update public.players set shield = shield + 1 where id = me.id;
      msg := 'ใช้' || w.name || ' เกี่ยวโล่ของ ' || v.name || ' มาเป็นของตัวเอง';
    else
      msg := 'ใช้' || w.name || ' กับ ' || v.name || ' แต่ไม่มีโล่ให้เกี่ยว';
    end if;
  elsif w.key = 'sling' then
    update public.players set prank = 1 where id = tg[1];
    msg := 'ใช้' || w.name || ' แกล้ง ' || public._name(tg[1]) || ' ให้อดกล่องสุ่มครั้งถัดไป';
  elsif w.key = 'glitter' then
    tg := public._random_others(me.id, 4);
    if cardinality(tg) = 0 then
      msg := 'ใช้' || w.name || ' แต่ยังไม่มีเพื่อนให้ขโมย';
    else
      msg := 'ใช้' || w.name || ' กับ ' || public._names(tg) || ' ' || public._steal_many(me.id, tg, 1);
    end if;
  elsif w.key = 'mirror' then
    if me.mirror > 0 then raise exception 'มีกระจกเงาตั้งอยู่แล้ว'; end if;
    update public.players set mirror = 1 where id = me.id;
    msg := 'ตั้ง' || w.name || ' ไว้ป้องกัน';
  else
    raise exception 'อาวุธนี้ยังไม่รองรับ';
  end if;
  update public.players set weapon = '' where id = me.id;
  msg := me.name || ' ' || msg;
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

create or replace function public.gift_points(target uuid, amt int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.players; t public.players; msg text;
begin
  me := public._me_student();
  if me.gifts < 1 then raise exception 'ไม่มีบัตรมอบคะแนน'; end if;
  select * into t from public.players where id = target and not is_teacher and id <> me.id;
  if not found then raise exception 'เลือกเพื่อนก่อน'; end if;
  amt := least(10, coalesce(amt, 0), me.points);
  if amt < 1 then raise exception 'คะแนนไม่พอ'; end if;
  update public.players set points = points - amt, gifts = gifts - 1 where id = me.id;
  perform public._add(target, amt);
  msg := me.name || ' มอบ ' || amt || ' คะแนนให้ ' || t.name;
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

-- ---------- ฟังก์ชันของครู ----------
create or replace function public.teacher_roster() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'username', username, 'name', name, 'points', points, 'boxes', boxes, 'shield', shield,
      'prank', prank, 'mirror', mirror, 'gifts', gifts, 'animal', animal, 'weapon', weapon,
      'last_checkin', last_checkin, 'xp', xp, 'level', public._level_of(xp)) order by name)
    from public.players where not is_teacher), '[]'::jsonb);
end $$;

create or replace function public.teacher_award(pid uuid, kind text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare msg text;
begin
  perform public._require_teacher();
  if kind = 'correct' then msg := public._award(pid, 5, 'ตอบถูก');
  elsif kind = 'help' then msg := public._award(pid, 3, 'ช่วยงาน');
  else raise exception 'ประเภทคะแนนไม่ถูกต้อง'; end if;
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

create or replace function public.teacher_adjust(pid uuid, delta int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.players; np int; msg text;
begin
  perform public._require_teacher();
  if delta is null or delta = 0 or abs(delta) > 1000 then raise exception 'จำนวนไม่ถูกต้อง'; end if;
  select * into p from public.players where id = pid and not is_teacher;
  if not found then raise exception 'ไม่พบนักเรียน'; end if;
  perform public._add(pid, delta);
  select points into np from public.players where id = pid;
  msg := 'ครูปรับคะแนน ' || p.name || ' ' || case when delta > 0 then '+' else '' end || delta || ' (เหลือ ' || np || ')';
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

create or replace function public.teacher_delete(pid uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.players;
begin
  perform public._require_teacher();
  select * into p from public.players where id = pid and not is_teacher;
  if not found then raise exception 'ไม่พบนักเรียน'; end if;
  delete from auth.users where id = pid;      -- แถวผู้เล่นถูกลบตามอัตโนมัติ
  perform public._log('ครูลบนักเรียน ' || p.name);
  return jsonb_build_object('ok', true, 'msg', 'ลบ ' || p.name || ' แล้ว');
end $$;

create or replace function public.teacher_get_settings() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  return jsonb_build_object(
    'join_code', (select value from public.settings where key = 'join_code'),
    'checkin_code', (select value from public.settings where key = 'checkin_code'),
    'level99_xp', public._pace());
end $$;

-- ส่ง null = ไม่เปลี่ยน, checkin_code ว่าง = ปิดเช็กชื่อ
create or replace function public.teacher_set_codes(join_code text default null, checkin_code text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  if join_code is not null then
    if length(trim(join_code)) < 6 then raise exception 'รหัสห้องต้องยาวอย่างน้อย 6 ตัว'; end if;
    update public.settings set value = upper(trim(join_code)) where key = 'join_code';
  end if;
  if checkin_code is not null then
    if length(trim(checkin_code)) <> 0 and length(trim(checkin_code)) < 4 then
      raise exception 'รหัสเช็กชื่อต้องยาวอย่างน้อย 4 ตัว (หรือเว้นว่างเพื่อปิดเช็กชื่อ)';
    end if;
    update public.settings set value = trim(checkin_code) where key = 'checkin_code';
  end if;
  return public.teacher_get_settings();
end $$;

-- ตั้ง XP รวมที่ต้องใช้ถึงเลเวล 99 (ยิ่งมากยิ่งอัปช้า) เลเวลของทุกคนคำนวณใหม่ทันที ไม่แจกรางวัลย้อนหลัง
create or replace function public.teacher_set_pace(total_xp int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  if total_xp is null or total_xp < 200 or total_xp > 20000 then raise exception 'XP เลเวล 99 ต้องอยู่ระหว่าง 200 ถึง 20000'; end if;
  update public.settings set value = total_xp::text where key = 'level99_xp';
  return public.teacher_get_settings();
end $$;

-- ---------- รหัสการบ้าน ----------
-- นักเรียนกรอกรหัส: ถูก = ได้คะแนน + กล่อง 1 ใบ (ใช้ได้คนละครั้งต่อรหัส)
-- รหัสผิดคืน ok=false (ไม่ raise) เพื่อให้ตัวนับผิดถูกบันทึก ผิดเกิน 8 ครั้งต่อวันถูกล็อก
create or replace function public.redeem_homework(code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.players; hw public.homework_codes; msg text;
        today date := (now() at time zone 'Asia/Bangkok')::date;
        c text := upper(trim(coalesce(code, '')));
begin
  me := public._me_student();
  if c = '' then raise exception 'กรอกรหัสการบ้านก่อน'; end if;
  if me.hw_fail_day = today and me.hw_fails >= 8 then
    return jsonb_build_object('ok', false, 'msg', 'ใส่รหัสการบ้านผิดเกินกำหนดของวันนี้ ให้ถามครู');
  end if;
  select * into hw from public.homework_codes h where h.code = c and h.active;
  if not found then
    update public.players
       set hw_fails = case when hw_fail_day = today then hw_fails + 1 else 1 end, hw_fail_day = today
     where id = me.id;
    return jsonb_build_object('ok', false, 'msg', 'รหัสการบ้านไม่ถูกต้อง หรือครูปิดรับแล้ว');
  end if;
  if exists (select 1 from public.homework_claims k where k.code_id = hw.id and k.player_id = me.id) then
    raise exception 'คุณรับคะแนนการบ้านนี้ไปแล้ว';
  end if;
  insert into public.homework_claims(code_id, player_id) values (hw.id, me.id);
  msg := public._award(me.id, hw.pts, 'ส่งการบ้าน: ' || hw.title);
  perform public._log(msg);
  return jsonb_build_object('ok', true, 'msg', msg);
end $$;

-- รายการรหัสของครู (ล่าสุด 30 รายการ) พร้อมจำนวนคนที่ส่งแล้ว
create or replace function public.teacher_hw_list() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  return coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
    select jsonb_build_object('id', h.id, 'code', h.code, 'title', h.title, 'pts', h.pts, 'active', h.active,
             'created_at', h.created_at,
             'claimed', (select count(*) from public.homework_claims k where k.code_id = h.id),
             'total', (select count(*) from public.players where not is_teacher)) x
      from public.homework_codes h order by h.id desc limit 30) t), '[]'::jsonb);
end $$;

-- สร้างรหัส: ไม่ใส่ code = สุ่ม 6 ตัว (ไม่มี O/0/I/1 ที่สับสน)
create or replace function public.teacher_hw_create(title text, pts int default 3, code text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare t text := trim(coalesce(title, '')); c text := upper(trim(coalesce(code, '')));
        chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea; i int; tries int := 0; hid bigint;
begin
  perform public._require_teacher();
  if t = '' or length(t) > 60 then raise exception 'ตั้งชื่อการบ้านก่อน (ไม่เกิน 60 ตัวอักษร)'; end if;
  if pts is null or pts < 1 or pts > 20 then raise exception 'คะแนนต้องอยู่ระหว่าง 1 ถึง 20'; end if;
  if c <> '' then
    if c !~ '^[A-Z0-9]{4,12}$' then raise exception 'รหัสใช้ได้เฉพาะ A-Z และตัวเลข ยาว 4–12 ตัว'; end if;
    if exists (select 1 from public.homework_codes h where h.code = c) then raise exception 'รหัสนี้มีอยู่แล้ว'; end if;
  else
    loop
      b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
      c := '';
      for i in 0..5 loop c := c || substr(chars, (get_byte(b, i) % 32) + 1, 1); end loop;
      exit when not exists (select 1 from public.homework_codes h where h.code = c);
      tries := tries + 1;
      if tries > 20 then raise exception 'สร้างรหัสไม่สำเร็จ ลองใหม่'; end if;
    end loop;
  end if;
  insert into public.homework_codes(code, title, pts) values (c, t, pts) returning id into hid;
  return jsonb_build_object('ok', true, 'id', hid, 'code', c, 'msg', 'สร้างรหัสการบ้าน ' || c || ' แล้ว');
end $$;

create or replace function public.teacher_hw_set_active(hid bigint, is_on boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  update public.homework_codes set active = coalesce(is_on, false) where id = hid;
  if not found then raise exception 'ไม่พบรหัสการบ้านนี้'; end if;
  return jsonb_build_object('ok', true, 'msg', case when is_on then 'เปิดรับรหัสแล้ว' else 'ปิดรับรหัสแล้ว' end);
end $$;

-- ลบรหัส (คะแนนที่แจกไปแล้วไม่ถูกหัก)
create or replace function public.teacher_hw_delete(hid bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  delete from public.homework_codes where id = hid;
  if not found then raise exception 'ไม่พบรหัสการบ้านนี้'; end if;
  return jsonb_build_object('ok', true, 'msg', 'ลบรหัสการบ้านแล้ว');
end $$;

-- ใครส่งแล้ว / ใครยังไม่ส่ง
create or replace function public.teacher_hw_detail(hid bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_teacher();
  if not exists (select 1 from public.homework_codes where id = hid) then raise exception 'ไม่พบรหัสการบ้านนี้'; end if;
  return jsonb_build_object(
    'id', hid,
    'done', coalesce((select jsonb_agg(p.name order by p.name) from public.players p
                       join public.homework_claims k on k.player_id = p.id and k.code_id = hid where not p.is_teacher), '[]'::jsonb),
    'missing', coalesce((select jsonb_agg(p.name order by p.name) from public.players p
                          where not p.is_teacher and not exists (select 1 from public.homework_claims k where k.player_id = p.id and k.code_id = hid)), '[]'::jsonb));
end $$;

-- ---------- สิทธิ์: ปิดทั้งหมดก่อน แล้วเปิดเฉพาะที่จำเป็น ----------
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select on public.game_rarity, public.game_animals, public.game_weapons, public.shop_items to authenticated;

grant execute on function
  public.get_me(), public.get_leaderboard(), public.get_classmates(), public.get_feed(),
  public.checkin(text), public.buy_item(text), public.open_box(), public.use_animal(uuid),
  public.use_weapon(uuid[]), public.gift_points(uuid, int),
  public.teacher_roster(), public.teacher_award(uuid, text), public.teacher_adjust(uuid, int),
  public.teacher_delete(uuid), public.teacher_get_settings(), public.teacher_set_codes(text, text),
  public.redeem_homework(text), public.teacher_hw_list(), public.teacher_hw_create(text, int, text),
  public.teacher_hw_set_active(bigint, boolean), public.teacher_hw_delete(bigint), public.teacher_hw_detail(bigint),
  public.teacher_set_pace(int)
  to authenticated;

-- ---------- ขั้นตอนหลังรัน ----------
-- 1) ดูรหัสห้องที่สุ่มให้ (ใช้ตอนสมัคร):
--      select value as join_code from public.settings where key = 'join_code';
-- 2) สมัครบัญชีครูในเว็บ (ชื่อผู้ใช้เช่น teacher) แล้วรันคำสั่งนี้เพื่อตั้งเป็นครู:
--      update public.players set is_teacher = true where username = 'teacher';
select value as join_code from public.settings where key = 'join_code';
