begin;
-- The application login is created separately by the operator. Never grant this
-- role to anon, authenticated, or a client using the PostgREST API.
create role lifeaxis_sync nologin nosuperuser nobypassrls;
create schema lifeaxis;
revoke all on schema lifeaxis from public;
grant usage on schema lifeaxis, auth to lifeaxis_sync;
grant execute on function auth.uid() to lifeaxis_sync;

create table lifeaxis.workspaces (
  id uuid primary key, owner_id uuid not null default auth.uid() references auth.users(id),
  seq bigint not null default 0 check(seq>=0), unique(id,owner_id)
);
create table lifeaxis.memberships (
  workspace_id uuid primary key, user_id uuid not null default auth.uid(),
  membership text not null default 'owner' check(membership='owner'),
  foreign key(workspace_id,user_id) references lifeaxis.workspaces(id,owner_id)
);
create table lifeaxis.operation_log (
  workspace_id uuid references lifeaxis.workspaces(id), batch_id uuid, device_id uuid not null,
  digest text not null, receipt jsonb not null, primary key(workspace_id,batch_id)
);
create table lifeaxis.change_log (
  workspace_id uuid references lifeaxis.workspaces(id), seq bigint not null,
  record_id uuid not null, entity_type text not null, version integer not null check(version>0),
  payload jsonb not null, primary key(workspace_id,seq), unique(workspace_id,record_id,version),
  check((payload->>'id')::uuid=record_id and (payload->>'version')::int=version),
  check(case when entity_type='workspaces' then record_id=workspace_id else (payload->>'workspace_id')::uuid=workspace_id end)
);
create table lifeaxis.upload_pages (
  workspace_id uuid references lifeaxis.workspaces(id), batch_id uuid, page integer check(page between 0 and 999),
  digest text not null, payload jsonb not null, received_at timestamptz not null default now(),
  primary key(workspace_id,batch_id,page)
);
alter table lifeaxis.workspaces enable row level security;
alter table lifeaxis.memberships enable row level security;
create policy owner on lifeaxis.workspaces to lifeaxis_sync using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy owner on lifeaxis.memberships to lifeaxis_sync using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant select,insert on lifeaxis.workspaces,lifeaxis.memberships to lifeaxis_sync;
grant update(seq) on lifeaxis.workspaces to lifeaxis_sync;
do $$
declare t text;
begin
  foreach t in array array['operation_log','change_log','upload_pages'] loop
    execute format('alter table lifeaxis.%I enable row level security',t);
    execute format('create policy member on lifeaxis.%I to lifeaxis_sync using (workspace_id in (select workspace_id from lifeaxis.memberships where user_id=(select auth.uid())))',t);
    execute format('grant select,insert on lifeaxis.%I to lifeaxis_sync',t);
  end loop;
end $$;
grant delete on lifeaxis.upload_pages to lifeaxis_sync;
commit;
