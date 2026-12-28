begin;
create schema classora;
revoke all on schema classora from public, anon, authenticated;
grant usage on schema classora to service_role;

create table classora.management_users (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 100),
  role text not null check (role in ('ADMIN','CR')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table classora.sessions (
  fingerprint text primary key check (fingerprint ~ '^[a-f0-9]{64}$'),
  account_id uuid not null references classora.management_users on delete cascade,
  touched timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on classora.sessions(account_id);
create index on classora.sessions(expires_at);

create table classora.events (
  occurred_at timestamptz not null default now(),
  account_id uuid not null,
  event text not null
);

-- A shared row serializes concurrent removals. Never allow a transition to zero.
create table classora.admin_guard (
  singleton boolean primary key default true check(singleton),
  active_count integer not null check(active_count >= 0)
);
insert into classora.admin_guard(active_count) values(0);

alter table classora.management_users enable row level security;
alter table classora.sessions enable row level security;
alter table classora.events enable row level security;
alter table classora.admin_guard enable row level security;
revoke all on all tables in schema classora from public, anon, authenticated, service_role;

create function classora.guard_roles() returns trigger
language plpgsql security definer set search_path = '' as $$
declare delta int := 0;
begin
  if tg_op <> 'INSERT' then
    if old.role = 'ADMIN' and old.is_active then delta := -1; end if;
    delete from classora.sessions where account_id = old.id;
  end if;
  if tg_op <> 'DELETE' and new.role = 'ADMIN' and new.is_active then delta := delta + 1; end if;
  if delta <> 0 then
    update classora.admin_guard set active_count = active_count + delta
      where active_count + delta > 0;
    if not found then raise exception 'LAST_ADMIN' using errcode = '23514'; end if;
  end if;
  insert into classora.events values(now(),coalesce(new.id,old.id),'ROLE_' || tg_op);
  return null;
end $$;
create trigger protect_roles after insert or update or delete on classora.management_users
for each row execute function classora.guard_roles();

-- Operator only. Supply a confirmed Auth UUID in a private SQL session.
create function classora.bootstrap_admin(account uuid, label text) returns void
language plpgsql set search_path = '' as $$
begin
  perform 1 from classora.admin_guard where active_count = 0 for update;
  if not found then raise exception 'ALREADY_PROVISIONED'; end if;
  if not exists(select 1 from auth.users where id = account and email_confirmed_at is not null
    and deleted_at is null and (banned_until is null or banned_until <= now()))
    then raise exception 'INVALID_ACCOUNT'; end if;
  insert into classora.management_users(id,display_name,role) values(account,label,'ADMIN');
end $$;
revoke execute on all functions in schema classora from public, anon, authenticated, service_role;

create function public.classora_session(op text, fingerprint text, account uuid default null,
  deadline timestamptz default null, replacement text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  member classora.management_users;
  ticket classora.sessions;
begin
  if op = 'login' then
    if deadline is null or deadline <= now() then return null; end if;
    delete from classora.sessions where expires_at <= now() or touched <= now() - interval '30 minutes';
  elsif op in ('check','logout','refresh') then
    select * into ticket from classora.sessions s where s.fingerprint = $2 for update;
    if not found then return null; end if;
    if ticket.expires_at <= now() or ticket.touched <= now() - interval '30 minutes' then
      delete from classora.sessions s where s.fingerprint = $2;
      return null;
    end if;
    account := ticket.account_id;
  else
    return null;
  end if;
  select m.* into member from classora.management_users m join auth.users u on u.id=m.id
    where m.id=account and m.is_active and u.deleted_at is null and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until <= now()) for share of m;
  if not found then return null; end if;
  if op = 'login' then
    insert into classora.sessions values($2,account,now(),least(deadline,now()+interval '1 hour'))
      returning * into ticket;
  elsif op = 'logout' then
    delete from classora.sessions s where s.fingerprint = $2;
  else
    update classora.sessions s set touched=now(),
      fingerprint=case when op='refresh' then replacement else $2 end where s.fingerprint=$2;
  end if;
  if op <> 'check' then insert into classora.events values(now(),account,op); end if;
  return jsonb_build_object('user',jsonb_build_object('id',member.id,'display_name',member.display_name,
    'role',member.role,'is_active',true),'expires_at',ticket.expires_at);
end $$;
revoke all on function public.classora_session from public, anon, authenticated;
grant execute on function public.classora_session to service_role;

insert into storage.buckets(id,name,public) values('classora-private','classora-private',false);
commit;
