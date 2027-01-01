create role authenticated nologin;
create role anonymous nologin;
create schema auth;
create schema neon_auth;
create table neon_auth."user"(id uuid primary key,email text,"emailVerified" boolean not null);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
revoke all on schema auth,neon_auth from public;
