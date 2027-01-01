begin;
-- This capability is private even from ordinary table readers. Return it only
-- after the original dispatcher has rechecked the actor, key and reservation.
create table classora.upload_grants (
  file_id uuid primary key references classora.files(id) on delete cascade,
  token text not null check (length(token) between 1 and 8192)
);
alter table classora.upload_grants enable row level security;
revoke all on classora.upload_grants from public, anon, authenticated, service_role;

create function classora.forget_upload_grant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from classora.upload_grants where file_id = old.id;
  return null;
end $$;
revoke all on function classora.forget_upload_grant() from public,anon,authenticated,service_role;
create trigger forget_upload_grant after update of status on classora.files
for each row when (old.status='started' and new.status<>'started')
execute function classora.forget_upload_grant();

alter function public.classora_classroom(text,jsonb) rename to classroom_v3;
alter function public.classroom_v3(text,jsonb) set schema classora;
revoke all on function classora.classroom_v3(text,jsonb) from public,anon,authenticated,service_role;
create function public.classora_classroom(op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,classora as $$
declare
  result jsonb;
  ticket classora.files;
  saved text;
begin
  if op='save_upload_grant' then
    select * into ticket from classora.files
      where id=(p->>'id')::uuid and secret_hash=p->>'secret_hash' for update;
    -- Allow initial signing only near creation. Even a delayed signing response
    -- must fit inside the existing ten-minute cleanup margin.
    if not found or ticket.status<>'started' or
       ticket.expires_at < clock_timestamp()+interval '115 minutes' then
      return '{"error":"SESSION_CLOSED"}';
    end if;
    insert into classora.upload_grants(file_id,token) values(ticket.id,p->>'token')
      on conflict(file_id) do nothing;
    select token into strict saved from classora.upload_grants where file_id=ticket.id;
    return jsonb_build_object('token',saved);
  end if;
  result:=classora.classroom_v3(op,p);
  if op='reserve' and result ? 'id' then
    select token into saved from classora.upload_grants where file_id=(result->>'id')::uuid;
    if saved is null and (result->>'expires_at')::timestamptz < clock_timestamp()+interval '115 minutes' then
      return '{"error":"SESSION_CLOSED"}';
    end if;
    return result || jsonb_build_object('upload_token',saved);
  end if;
  return result;
end $$;
revoke all on function public.classora_classroom(text,jsonb) from public,anon,authenticated;
grant execute on function public.classora_classroom(text,jsonb) to service_role;
commit;
