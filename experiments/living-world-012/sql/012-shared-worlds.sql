-- JUBILEE 2027 / LIVING WORLD 012. Candidate additive migration for a dedicated
-- fellowSHIP-compatible test database, AFTER native identity/room migrations.
-- No production changes made. No client can choose its subject or write directly.
begin;
create schema living_world;
revoke all on schema living_world from public, anonymous, authenticated;
grant usage on schema living_world to authenticated;
create table living_world.gates(
 id uuid primary key default gen_random_uuid(),
 source_room uuid not null references public.rooms(id),
 destination_room uuid not null references public.rooms(id),
 opened_by uuid not null references neon_auth."user"(id),
 opened_at timestamptz not null default now(),
 revoked_at timestamptz,
 check(source_room<>destination_room)
);
create unique index lw_one_open_gate on living_world.gates(source_room,destination_room) where revoked_at is null;
create index lw_gates_dest on living_world.gates(destination_room);
create index lw_gates_source on living_world.gates(source_room);
create table living_world.parcels(
 id uuid primary key default gen_random_uuid(),
 seq bigint generated always as identity unique,
 gate_id uuid not null references living_world.gates(id),
 sender uuid not null references neon_auth."user"(id),
 nonce uuid not null,
 digest text not null check(digest ~ '^sha256:[0-9a-f]{64}$'),
 body_text text not null check(octet_length(body_text) between 2 and 10000),
 sent_at timestamptz not null default now(),
 unique(gate_id,nonce), unique(gate_id,digest)
);
create index lw_parcels_gate_seq on living_world.parcels(gate_id,seq);
create table living_world.decisions(
 parcel_id uuid primary key references living_world.parcels(id),
 actor uuid not null references neon_auth."user"(id),
 decision text not null check(decision in ('KEPT','DECLINED')),
 decided_at timestamptz not null default now()
);
-- Read authority comes from unmodified fellowSHIP helpers. Two parties can see
-- the explicitly offered clean parcel, but not the other room's tasks/journal.
create function living_world.can_read_gate(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from living_world.gates a where a.id=g and
 (private.room_can_read(a.source_room) or private.room_can_read(a.destination_room)));
$$;
create function living_world.can_read_parcel(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from living_world.parcels a where a.id=p and living_world.can_read_gate(a.gate_id));
$$;
-- Verified-email actor only. This accesses the current subject, never arbitrary accounts.
create function living_world.actor() returns uuid
language sql stable security definer set search_path = '' as $$
 select u.id from neon_auth."user" u where u.id=private.current_uid() and u."emailVerified" is true;
$$;
alter table living_world.gates enable row level security;
alter table living_world.parcels enable row level security;
alter table living_world.decisions enable row level security;
create policy gate_read on living_world.gates for select to authenticated using(living_world.actor() is not null and living_world.can_read_gate(id));
create policy parcel_read on living_world.parcels for select to authenticated using(living_world.actor() is not null and living_world.can_read_gate(gate_id));
create policy decision_read on living_world.decisions for select to authenticated using(living_world.actor() is not null and living_world.can_read_parcel(parcel_id));
revoke all on all tables in schema living_world from public,anonymous,authenticated;
grant select on living_world.gates,living_world.parcels,living_world.decisions to authenticated;
-- Receiving owner opens a specific route. No grant by sender or by an editor.
create function living_world.open_gate(src uuid,dst uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a uuid:=living_world.actor(); g uuid;
begin
 if a is null or not private.room_is_owner(dst) or src=dst or not exists(select 1 from public.rooms where id=src) then raise exception 'Gate refused'; end if;
 insert into living_world.gates(source_room,destination_room,opened_by) values(src,dst,a)
 on conflict(source_room,destination_room) where revoked_at is null do nothing returning id into g;
 if g is null then select id into g from living_world.gates where source_room=src and destination_room=dst and revoked_at is null; end if;
 return g;
end; $$;
create function living_world.revoke_gate(g uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if living_world.actor() is null then raise exception 'Gate refused'; end if;
 update living_world.gates set revoked_at=now() where id=g and revoked_at is null and private.room_is_owner(destination_room);
 if not found then raise exception 'Gate refused'; end if;
 return true;
end; $$;
-- Exact 011 portable body only, no user-supplied authority or private records.
create function living_world.send_fruit(g uuid,request_nonce uuid,expected_digest text,canonical_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a uuid:=living_world.actor(); route living_world.gates%rowtype; b jsonb; old living_world.parcels%rowtype; answer uuid; k text;
begin
 select * into route from living_world.gates where id=g for update;
 if a is null or route.id is null or not private.room_is_owner(route.source_room) or request_nonce is null then raise exception 'Send refused'; end if;
 if canonical_body is null or octet_length(canonical_body)>10000 or expected_digest is null or expected_digest <> ('sha256:' || encode(sha256(convert_to(canonical_body,'UTF8')),'hex')) then raise exception 'Digest mismatch'; end if;
 b:=canonical_body::jsonb;
 if jsonb_typeof(b)<>'object' or (select count(*) from jsonb_object_keys(b))<>7 or not (b ?& array['title','method','check','origin','kind','authority','status']) then raise exception 'Invalid fruit'; end if;
 foreach k in array array['title','method','check','origin','kind','authority','status'] loop
  if jsonb_typeof(b->k)<>'string' or length(btrim(b->>k))=0 then raise exception 'Invalid fruit'; end if;
 end loop;
 if length(b->>'title')>120 or length(b->>'method')>500 or length(b->>'check')>500 or
 b->>'origin' not in ('waseca','mirage','humkin','jubilee','neighbors') or
 b->>'kind' not in ('method','station','artifact','capability','relationship') or
 b->>'authority'<>'NONE' or b->>'status'<>'OWNER_REPORTED_METHOD' then raise exception 'Invalid fruit'; end if;
 -- Replay of a previously committed nonce is read-only. Changed nonce material refuses.
 select * into old from living_world.parcels where gate_id=g and nonce=request_nonce;
 if found then
  if old.sender=a and old.digest=expected_digest and old.body_text=canonical_body then return old.id; end if;
  raise exception 'Nonce conflict';
 end if;
 if route.revoked_at is not null then raise exception 'Gate closed'; end if;
 select * into old from living_world.parcels where gate_id=g and digest=expected_digest;
 if found then
  if old.sender=a and old.body_text=canonical_body then return old.id; end if;
  raise exception 'Digest conflict';
 end if;
 insert into living_world.parcels(gate_id,sender,nonce,digest,body_text) values(g,a,request_nonce,expected_digest,canonical_body) returning id into answer;
 return answer;
end; $$;
create function living_world.decide_fruit(p uuid,choice text) returns text
language plpgsql security definer set search_path = '' as $$
declare a uuid:=living_world.actor(); route living_world.gates%rowtype; previous text;
begin
 -- Gate lock serializes revocation, send and admission for this route.
 select g.* into route from living_world.gates g join living_world.parcels x on x.gate_id=g.id where x.id=p for update of g;
 if a is null or route.id is null or not private.room_is_owner(route.destination_room) or choice not in ('KEPT','DECLINED') or choice is null then raise exception 'Decision refused'; end if;
 select decision into previous from living_world.decisions where parcel_id=p;
 if found then if previous=choice then return previous; end if; raise exception 'Decision already final'; end if;
 if route.revoked_at is not null and choice='KEPT' then raise exception 'Gate closed'; end if;
 insert into living_world.decisions(parcel_id,actor,decision) values(p,a,choice);return choice;
end; $$;
revoke all on all functions in schema living_world from public,anonymous,authenticated;
grant execute on function living_world.actor(),living_world.can_read_gate(uuid),living_world.can_read_parcel(uuid),living_world.open_gate(uuid,uuid),living_world.revoke_gate(uuid),living_world.send_fruit(uuid,uuid,text,text),living_world.decide_fruit(uuid,text) to authenticated;
commit;
