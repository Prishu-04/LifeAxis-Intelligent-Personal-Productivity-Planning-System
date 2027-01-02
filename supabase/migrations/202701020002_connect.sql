begin;
create table lifeaxis.connections (
  workspace_id uuid references lifeaxis.memberships(workspace_id), id uuid not null,
  provider text not null, subject text not null, label text not null, scopes text[] not null,
  vault text not null, cursor_value text, last_success timestamptz, problem text,
  next_allowed timestamptz not null default now(),
  primary key(workspace_id,id), unique(workspace_id,provider,subject)
);
create table lifeaxis.oauth_flows (
  workspace_id uuid references lifeaxis.memberships(workspace_id), state_hash text primary key,
  session_hash text not null, provider text not null, scopes text[] not null, verifier text not null,
  target uuid, expires_at timestamptz not null default now()+interval '5 minutes',
  foreign key(workspace_id,target) references lifeaxis.connections(workspace_id,id) on delete cascade
);
create table lifeaxis.connector_jobs (
  workspace_id uuid, connection_id uuid, attempts int not null default 0, lease uuid,
  available_at timestamptz not null default now(), primary key(workspace_id,connection_id),
  foreign key(workspace_id,connection_id) references lifeaxis.connections(workspace_id,id) on delete cascade
);
create table lifeaxis.connector_resources (
  workspace_id uuid, connection_id uuid, external_id text, kind text not null, label text not null,
  primary key(workspace_id,connection_id,kind,external_id),
  foreign key(workspace_id,connection_id) references lifeaxis.connections(workspace_id,id) on delete cascade
);
create table lifeaxis.connector_events (
  workspace_id uuid, connection_id uuid, delivery text, received_at timestamptz not null default now(),
  primary key(workspace_id,connection_id,delivery),
  foreign key(workspace_id,connection_id) references lifeaxis.connections(workspace_id,id) on delete cascade
);
do $$
declare t text;
begin
  foreach t in array array['connections','oauth_flows','connector_jobs','connector_resources','connector_events'] loop
    execute format('alter table lifeaxis.%I enable row level security',t);
    execute format('create policy member on lifeaxis.%I to lifeaxis_sync using (workspace_id in (select workspace_id from lifeaxis.memberships where user_id=(select auth.uid())))',t);
    execute format('grant select,insert,update,delete on lifeaxis.%I to lifeaxis_sync',t);
  end loop;
end $$;
commit;
