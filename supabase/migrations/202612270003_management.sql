begin;
create table classora.assignments (
 subject_id uuid primary key references classora.subjects on delete cascade,
 revision integer not null default 0, draft jsonb not null default '{}', published jsonb not null default '{}'
);
create table classora.seminar_changes (
 id uuid primary key default gen_random_uuid(),
 subject_id uuid not null references classora.subjects on delete cascade,
 student_id uuid not null references classora.students,
 revision integer not null, before_state text not null, state text not null check(state in ('pending','completed','postponed')),
 actor uuid not null, changed_at timestamptz default now(), is_undo boolean default false,
 unique(subject_id,student_id,revision)
);
create table classora.cleanup (
 id uuid primary key, retry_after timestamptz, bytes bigint not null
);
alter table classora.assignments enable row level security;
alter table classora.seminar_changes enable row level security;
alter table classora.cleanup enable row level security;
create view classora.latest as select distinct on(subject_id,student_id) *
 from classora.seminar_changes order by subject_id,student_id,revision desc;
create or replace view classora.readiness as
 select sub.id,jsonb_build_object('subject',to_jsonb(sub),'rows',a.items,'counts',jsonb_build_object(
 'total_active_students',a.total,'submitted',a.submitted,'pending',a.total-a.submitted,'done',a.done,'problem',0),'copy_pending','[]'::jsonb) payload
 from classora.subjects sub cross join lateral (
 select count(*) total,count(v.version_id) submitted,count(*) filter(where l.state='completed') done,
 coalesce(jsonb_agg(jsonb_build_object('student_id',s.id,'roll_number',s.roll_number,'student_is_active',true,
 'submission_state',coalesce(v.readiness,'Pending'),'version_id',v.version_id,'original_filename',v.original_filename,
 'detected_format',v.detected_format,'uploaded_by_cr',coalesce(v.uploaded_by_cr,false),
 'activated_at_ist',v.activated_at_ist,'preview_status',coalesce(v.preview_status,'not_required'),'topic',t.published->>s.id::text,
 'seminar',coalesce(l.state,'pending'),'revision',coalesce(l.revision,0),'change_id',case when not l.is_undo then l.id end,
 'is_done',coalesce(l.state='completed',false),'done_at_ist',case when l.state='completed' then l.changed_at end)
 order by s.roster_order),'[]') items
 from classora.students s left join classora.current_files v on v.student_id=s.id and v.subject_id=sub.id
 left join classora.latest l on l.student_id=s.id and l.subject_id=sub.id
 left join classora.assignments t on t.subject_id=sub.id where s.is_active
 ) a;
revoke all on classora.latest,classora.assignments,classora.seminar_changes,classora.cleanup from public,anon,authenticated,service_role;

-- Preserve the existing transfer contract. Only the checked dispatcher is exposed.
alter function public.classora_classroom(text,jsonb) set schema classora;
revoke all on function classora.classora_classroom from public,anon,authenticated,service_role;
create function public.classora_classroom(op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,classora set timezone='Asia/Kolkata' as $$
declare
 actor_id uuid := (p->>'actor')::uuid;
 sid uuid := (p->>'subject_id')::uuid;
 uid uuid := (p->>'student_id')::uuid;
 target uuid := (p->>'id')::uuid;
 rec seminar_changes;
 alloc assignments;
 ver files;
 cur uuid;
 desired text := p->>'state';
 result jsonb;
 amt bigint;
 label text;
begin
 if op in ('targets','assign','revoke_cr','delete_admin','impact','delete_subject') then
  perform pg_advisory_xact_lock(432781);
  perform 1 from management_users where id=actor_id and is_active and role='ADMIN' for share;
  if not found then return '{"error":"FORBIDDEN"}'; end if;
  if op='targets' then
   return jsonb_build_object('users',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'label',
     coalesce(m.display_name,u.email)||' ('||left(u.id::text,8)||')') order by u.email)
     from auth.users u left join management_users m on u.id=m.id where
     case p->>'purpose'
      when 'assign-cr' then m.id is null and u.email is not null and u.email_confirmed_at is not null and u.deleted_at is null and coalesce(u.banned_until<=now(),true)
      when 'remove-cr' then m.role='CR'
      when 'delete-admin' then m.role='ADMIN'
      else false end),'[]'));
  elsif op='assign' then
   insert into management_users(id,display_name,role)
    select id,left(email,100),'CR' from auth.users where id=target and email is not null and email_confirmed_at is not null
     and deleted_at is null and coalesce(banned_until<=now(),true) on conflict do nothing;
   if not found then return '{"error":"INELIGIBLE"}'; end if;
  elsif op='revoke_cr' then
   delete from management_users where id=target and role='CR';
   if not found then return '{"error":"NOT_FOUND"}'; end if;
  elsif op='delete_admin' then
   perform 1 from management_users where id=target and role='ADMIN' for update;
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   if not exists(select from management_users m join auth.users u on u.id=m.id where m.role='ADMIN' and m.is_active and m.id<>target
    and u.deleted_at is null and u.email_confirmed_at is not null and coalesce(u.banned_until<=now(),true)) then return '{"error":"LAST_ADMIN"}'; end if;
   delete from auth.users where id=target;
  else
   select name into label from subjects where id=target for update;
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   select jsonb_build_object('name',label,'files',count(*),'bytes',coalesce(sum(file_size_bytes),0),
    'presentations',count(*) filter(where status='active'),
    'snapshot',md5(label||coalesce(string_agg(id::text||status,',' order by id),''))) into result
    from files where subject_id=target and status<>'removed';
   if op='impact' then return result; end if;
   if result->>'snapshot' is distinct from p->>'snapshot' then return '{"error":"STALE_IMPACT"}'; end if;
   insert into cleanup select id,greatest(expires_at+interval '10 minutes',now()),file_size_bytes
    from files where subject_id=target and status<>'removed';
   delete from files where subject_id=target;
   delete from subjects where id=target;
  end if;
  insert into events values(now(),actor_id,op||':'||target::text);
  return '{"success":true}';
 end if;
 if op='reserve' then
   perform pg_advisory_xact_lock(432780);
   if not exists(select from files where request_hash=p->>'request_hash') and
      (select coalesce(sum(bytes),0) from cleanup)+(select coalesce(sum(file_size_bytes),0) from files where status<>'removed')+(p->>'bytes')::int>900000000
     then return '{"error":"STORAGE_LIMIT"}'; end if;
 end if;
 if op='cleanup' then
  return coalesce((select jsonb_agg(id) from (select id from cleanup where retry_after<=now()
    union all select id from files where status in ('started','cancelled','purging') and expires_at<now()-interval '10 minutes' limit 10) jobs),'[]');
 elsif op='cleaned' then
  delete from cleanup where id in (select value::uuid from jsonb_array_elements_text(p->'ids'));
 elsif op='dashboard' then
  result:=classora.classora_classroom(op,p);
  if result?'error' then return result; end if;
  return result||jsonb_build_object('rows',coalesce((select jsonb_agg(r||jsonb_build_object('topic',a.published->>uid::text,
   'seminar',coalesce(l.state,'pending')) order by pos)
    from jsonb_array_elements(result->'rows') with ordinality x(r,pos)
    left join assignments a on a.subject_id=(r#>>'{subject,id}')::uuid
    left join latest l on l.subject_id=(r#>>'{subject,id}')::uuid and l.student_id=uid),'[]'));
 end if;
 if op not in ('manage_subjects','topics','save_topics','publish_topics','seminar','undo','storage','history','restore','export') then
   return classora.classora_classroom(op,p);
 end if;
 perform 1 from management_users where id=actor_id and role='CR' and is_active for share;
 if not found then return '{"error":"FORBIDDEN"}'; end if;
 if op='manage_subjects' then
   result:=classora.classora_classroom(op,p);
   return jsonb_build_object('subjects',coalesce((select jsonb_agg(jsonb_set(r,'{progress,done_count}',to_jsonb(
    (select count(*) from latest l join students s on s.id=l.student_id where s.is_active and l.subject_id=(r->>'id')::uuid and l.state='completed'))) order by pos)
    from jsonb_array_elements(result->'subjects') with ordinality x(r,pos)),'[]'));
 elsif op='storage' then
   select coalesce(sum(file_size_bytes),0)+(select coalesce(sum(bytes),0) from cleanup) into amt from files where status<>'removed';
   return jsonb_build_object('used',amt,'limit',900000000,'subjects',coalesce((select jsonb_agg(row_to_json(t)) from
    (select s.name,coalesce(sum(f.file_size_bytes),0) bytes,coalesce(sum(f.file_size_bytes) filter(where status in ('previous','superseded')),0) older
     from subjects s left join files f on f.subject_id=s.id and f.status<>'removed' group by s.id order by s.name) t),'[]'));
 elsif op='history' then
   return jsonb_build_object('versions',coalesce((select jsonb_agg(jsonb_build_object('version_id',f.id,'student_id',f.student_id,
    'roll_number',st.roll_number,'subject_id',f.subject_id,'subject_name',s.name,'version_number',f.version_number,
    'original_filename',f.original_filename,'detected_format',f.detected_format,'status','replaced','deactivated_at_ist',f.activated_at_ist)
    order by f.version_number desc) from files f join students st on st.id=f.student_id join subjects s on s.id=f.subject_id
    where status='previous' and (sid is null or f.subject_id=sid) and (uid is null or f.student_id=uid)),'[]'));
 elsif op='restore' then
   select subject_id into sid from files where id=target;
 elsif op='undo' then
   select subject_id,student_id into sid,uid from seminar_changes where id=target;
 end if;
 perform 1 from subjects where id=sid for update;
 if not found then return '{"error":"NOT_FOUND"}'; end if;
 if op='export' then
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('id',version_id,'roll',roll_number,'format',detected_format)
   order by roll_number) from current_files where subject_id=sid),'[]'));
 elsif op='restore' then
  select * into ver from files where id=target and status='previous' for update;
  if not found then return '{"error":"STALE_VERSION"}'; end if;
  select id into cur from files where subject_id=sid and student_id=ver.student_id and status='active';
  if cur is distinct from (p->>'expected')::uuid then return '{"error":"STALE_VERSION"}'; end if;
  update files set status='previous' where id=cur;
  update files set status='active',activated_at_ist=now() where id=target;
  insert into events values(now(),actor_id,'restore:'||target::text);
  return jsonb_build_object('version_id',target,'status','active');
 elsif op in ('topics','save_topics','publish_topics') then
  select * into alloc from assignments where subject_id=sid;
  if op='topics' then return jsonb_build_object('draft',coalesce(alloc.draft,'{}'),'revision',coalesce(alloc.revision,0)); end if;
  if coalesce(alloc.revision,0) is distinct from (p->>'revision')::int then return '{"error":"STALE_REVISION"}'; end if;
  if op='save_topics' then
   if exists(select from jsonb_each_text(p->'draft') d where not exists(select from students where is_active and id::text=d.key))
    then return '{"error":"INVALID_STUDENT"}'; end if;
   insert into assignments(subject_id,draft,revision) values(sid,p->'draft',1)
    on conflict(subject_id) do update set draft=excluded.draft,revision=assignments.revision+1;
  else
   update assignments set published=draft,revision=revision+1 where subject_id=sid;
   if not found then return '{"error":"SAVE_DRAFT_FIRST"}'; end if;
  end if;
  return jsonb_build_object('revision',coalesce(alloc.revision,0)+1);
 end if;
 perform 1 from students where id=uid and is_active for share;
 if not found then return '{"error":"NOT_FOUND"}'; end if;
 select * into rec from latest where student_id=uid and subject_id=sid;
 if op='undo' then
   if rec.id is distinct from target or rec.is_undo then return '{"error":"STALE_REVISION"}'; end if;
   desired:=rec.before_state;
 elsif coalesce(rec.revision,0) is distinct from (p->>'revision')::int then return '{"error":"STALE_REVISION"}';
 end if;
 insert into seminar_changes(subject_id,student_id,revision,before_state,state,actor,is_undo)
 values(sid,uid,coalesce(rec.revision,0)+1,coalesce(rec.state,'pending'),desired,actor_id,op='undo') returning id into cur;
 return jsonb_build_object('change_id',cur,'revision',coalesce(rec.revision,0)+1,'state',desired);
end $$;
revoke all on function public.classora_classroom from public,anon,authenticated;
grant execute on function public.classora_classroom to service_role;
commit;
