begin;
create or replace function public.classora_session(op text, fingerprint text, account uuid default null,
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
    insert into classora.sessions values($2,account,now(),case when member.role='CR' then now()+interval '8 hours' else least(deadline,now()+interval '1 hour') end)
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

create table classora.students (
 id uuid primary key default gen_random_uuid(),
 roll_number text not null unique check(roll_number ~ '^[A-Z0-9_-]{1,32}$'),
 roster_order bigint generated always as identity unique,
 is_active boolean not null default true,
 created_at_ist timestamptz default now(), updated_at_ist timestamptz default now()
);
create table classora.subjects (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 150),
 student_uploads_enabled boolean not null default true,
 created_at_ist timestamptz default now(), updated_at_ist timestamptz default now()
);
create unique index subject_name on classora.subjects(lower(name));

-- A null student identifies a CR allocation document. Pending objects never appear in public queries.
create table classora.files (
 id uuid primary key default gen_random_uuid(),
 subject_id uuid not null references classora.subjects,
 student_id uuid references classora.students,
 actor uuid,
 expected uuid,
 request_hash text unique not null,
 secret_hash text not null,
 original_filename text not null,
 detected_format text not null,
 file_size_bytes integer not null check(file_size_bytes between 1 and 26214400),
 status text not null default 'started' check(status in ('started','cancelled','draft','published','superseded','active','previous','purging','removed')),
 version_number integer,
 created_at_ist timestamptz default now(),
 expires_at timestamptz default now()+interval '2 hours',
 activated_at_ist timestamptz,
 published_at_ist timestamptz,
 check(student_id is not null or actor is not null)
);
create unique index current_file on classora.files(subject_id,student_id) where status='active';
create unique index published_topic on classora.files(subject_id) where status='published';
create index history on classora.files(subject_id,student_id,version_number desc);
alter table classora.students enable row level security;
alter table classora.subjects enable row level security;
alter table classora.files enable row level security;
revoke all on classora.students,classora.subjects,classora.files from public,anon,authenticated,service_role;
update storage.buckets set file_size_limit=26214400 where id='classora-private' and not public;

create view classora.current_files as
 select f.id version_id,s.roll_number,f.subject_id,f.student_id,f.version_number,f.original_filename,
 f.detected_format,f.file_size_bytes,'Submitted'::text readiness,
 case when f.detected_format='PDF' then 'ready' else 'not_required' end preview_status,
 f.actor is not null uploaded_by_cr,f.activated_at_ist
 from classora.files f join classora.students s on s.id=f.student_id
 where f.status='active' and s.is_active;
create view classora.catalog as
 select s.*,exists(select from classora.files where subject_id=s.id and status='published') has_topic_allocation
 from classora.subjects s;
revoke all on classora.catalog,classora.current_files from public,anon,authenticated,service_role;

create view classora.readiness as
 select sub.id, jsonb_build_object('subject',to_jsonb(sub),'rows',a.items,'counts',jsonb_build_object(
  'total_active_students',a.total,'submitted',a.submitted,'pending',a.total-a.submitted,'done',0,'problem',0),'copy_pending','[]'::jsonb) payload
 from classora.subjects sub cross join lateral (
   select count(*) total,count(v.version_id) submitted,coalesce(jsonb_agg(jsonb_build_object('student_id',s.id,'roll_number',s.roll_number,
    'student_is_active',true,'submission_state',coalesce(v.readiness,'Pending'),'version_id',v.version_id,
    'original_filename',v.original_filename,'detected_format',v.detected_format,'uploaded_by_cr',coalesce(v.uploaded_by_cr,false),
    'preview_status',coalesce(v.preview_status,'not_required'),'is_done',false,'done_at_ist',null) order by s.roster_order),'[]') items
   from classora.students s left join classora.current_files v on v.student_id=s.id and v.subject_id=sub.id where s.is_active
 ) a;
revoke all on classora.readiness from public,anon,authenticated,service_role;

create function public.classora_classroom(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog,classora set timezone='Asia/Kolkata' as $$
declare
 sid uuid := (p->>'subject_id')::uuid;
 uid uuid := (p->>'student_id')::uuid;
 actor_id uuid := (p->>'actor')::uuid;
 fid uuid := (p->>'id')::uuid;
 prev uuid;
 f files;
 sub subjects;
 st students;
 n int;
 result jsonb;
begin
 if actor_id is not null then
   perform 1 from management_users where id=actor_id and role='CR' and is_active for share;
   if not found then return '{"error":"FORBIDDEN"}'; end if;
 elsif op in ('roster','import','edit_student','create_subject','edit_subject','manage_subjects','versions','publish','remove_topic','readiness','class_readiness') then
   return '{"error":"FORBIDDEN"}';
 end if;

 if op='students' then
   return jsonb_build_object('students',coalesce((select jsonb_agg(jsonb_build_object('id',id,'roll_number',roll_number) order by roster_order) from students where is_active),'[]'));
 elsif op='roster' then
   return jsonb_build_object('students',coalesce((select jsonb_agg(to_jsonb(s)-'roster_order' order by roster_order)
    from students s where not(p?'active') or is_active=(p->>'active')::boolean),'[]'));
 elsif op='import' then
   insert into students(roll_number) select value from jsonb_array_elements_text(p->'rolls');
   get diagnostics n=row_count;
   if n=1 then select * into st from students where roll_number=p->'rolls'->>0; end if;
   return jsonb_build_object('imported_count',n,'student',to_jsonb(st)-'roster_order');
 elsif op='edit_student' then
   update students set roll_number=coalesce(p->>'roll_number',roll_number),
    is_active=coalesce((p->>'is_active')::boolean,is_active),updated_at_ist=now()
    where id=uid returning * into st;
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   return jsonb_build_object('student',to_jsonb(st)-'roster_order');
 elsif op='create_subject' or op='edit_subject' then
   if op='create_subject' then insert into subjects(name) values(p->>'name') returning * into sub;
   else
    update subjects set name=coalesce(p->>'name',name),
     student_uploads_enabled=coalesce((p->>'student_uploads_enabled')::boolean,student_uploads_enabled),
     updated_at_ist=now() where id=sid returning * into sub;
    if not found then return '{"error":"NOT_FOUND"}'; end if;
   end if;
   return jsonb_build_object('subject',to_jsonb(sub));
 elsif op='subjects' then
   return jsonb_build_object('subjects',coalesce((select jsonb_agg(c order by created_at_ist,id) from catalog c),'[]'));
 elsif op='dashboard' then
   select * into st from students where is_active and id=uid;
   if not found then return '{"error":"SELECT_ROLL_AGAIN"}'; end if;
   return jsonb_build_object('roll_number',st.roll_number,'rows',coalesce((select jsonb_agg(jsonb_build_object(
    'subject',to_jsonb(c),'presentation',to_jsonb(v)-'student_id') order by c.created_at_ist,c.id)
    from catalog c left join current_files v on v.subject_id=c.id and v.student_id=uid),'[]'));
 elsif op='manage_subjects' then
   select count(*) into n from students where is_active;
   return jsonb_build_object('subjects',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('progress',jsonb_build_object(
    'total_active_students',n,'submitted_count',coalesce(a.total,0),'pending_count',n-coalesce(a.total,0),
    'problem_count',0,'done_count',0)) order by c.created_at_ist,c.id)
    from catalog c left join (select subject_id,count(*) total from current_files group by subject_id) a on a.subject_id=c.id),'[]'));
 elsif op='class_readiness' then
   return jsonb_build_object('items',coalesce((select jsonb_agg(payload) from classora.readiness),'[]'));
 elsif op in ('presentations','readiness') then
   select * into sub from subjects where id=sid;
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   if op='presentations' then
    return jsonb_build_object('subject',sub,'presentations',coalesce((select jsonb_agg(to_jsonb(v)-'student_id' order by s.roster_order)
     from current_files v join students s on s.id=v.student_id where subject_id=sid and (not(p?'roll') or v.roll_number=p->>'roll')),'[]'));
   end if;
   return (select payload from classora.readiness where id=sid);
 end if;

 if op='reserve' then
   perform pg_advisory_xact_lock(432780);
   select * into sub from subjects where id=sid for share;
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   if p?'roll' then
     select * into st from students where roll_number=p->>'roll' and is_active for share;
     if not found or (uid is not null and uid<>st.id) then return '{"error":"SELECT_ROLL_AGAIN"}'; end if;
     uid:=st.id;
     if not sub.student_uploads_enabled and actor_id is null then return '{"error":"SUBJECT_LOCKED"}'; end if;
   elsif actor_id is null then return '{"error":"FORBIDDEN"}';
   end if;
   select * into f from files where request_hash=p->>'request_hash';
   if found then
     if f.secret_hash<>p->>'secret_hash' or f.actor is distinct from actor_id or f.student_id is distinct from uid then return '{"error":"KEY_REUSED"}'; end if;
     if f.status<>'started' or f.expires_at<=now() then return '{"error":"SESSION_CLOSED"}'; end if;
     return to_jsonb(f);
   end if;
   select id into prev from files where subject_id=sid and student_id=uid and status='active';
   if p?'expected' and prev is distinct from (p->>'expected')::uuid then return '{"error":"STALE_VERSION"}'; end if;
   if (select coalesce(sum(file_size_bytes),0) from files where status<>'removed')+(p->>'bytes')::int > 900000000
     then return '{"error":"STORAGE_LIMIT"}'; end if;
   if (select count(*) from files where status='started' and expires_at>now() and subject_id=sid and student_id is not distinct from uid)>=3
     then return '{"error":"TOO_MANY_REQUESTS"}'; end if;
   insert into files(subject_id,student_id,actor,expected,request_hash,secret_hash,original_filename,detected_format,file_size_bytes)
    values(sid,uid,actor_id,prev,p->>'request_hash',p->>'secret_hash',p->>'filename',p->>'format',(p->>'bytes')::int)
    returning * into f;
   return to_jsonb(f);
 elsif op in ('inspect','commit','cancel','heartbeat') then
   select * into f from files where id=fid and secret_hash=p->>'secret_hash' and actor is not distinct from actor_id for update;
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   if f.activated_at_ist is not null and op in ('commit','inspect') then return to_jsonb(f); end if;
   if f.status<>'started' or f.expires_at<=now() then return '{"error":"SESSION_CLOSED"}'; end if;
   if op='cancel' then
    update files set status='cancelled' where id=fid returning * into f;
   elsif op='commit' then
    select * into sub from subjects where id=f.subject_id for update;
    if not found then return '{"error":"NOT_FOUND"}'; end if;
    if f.student_id is not null then
     perform 1 from students where id=f.student_id and is_active for share;
     if not found then return '{"error":"SELECT_ROLL_AGAIN"}'; end if;
     if not sub.student_uploads_enabled and f.actor is null then return '{"error":"SUBJECT_LOCKED"}'; end if;
     select id into prev from files where subject_id=f.subject_id and student_id=f.student_id and status='active';
     if prev is distinct from f.expected then return '{"error":"STALE_VERSION"}'; end if;
     update files set status='previous' where id=prev;
    end if;
    select coalesce(max(version_number),0)+1 into n from files where subject_id=f.subject_id and student_id is not distinct from f.student_id;
    update files set version_number=n,activated_at_ist=now(),status=case when student_id is null then 'draft' else 'active' end
      where id=fid returning * into f;
    update files set status='purging' where subject_id=f.subject_id and student_id=f.student_id and status='previous' and version_number<=n-3;
   end if;
   return to_jsonb(f);
 elsif op='cleanup' then
   return coalesce((select jsonb_agg(id) from (select id from files where status in ('started','cancelled','purging')
    and expires_at<now()-interval '10 minutes' order by expires_at limit 10) q),'[]');
 elsif op='cleaned' then
   update files set status='removed' where status in ('started','cancelled','purging') and id in (select value::uuid from jsonb_array_elements_text(p->'ids'));
   return '{}';
 elsif op='versions' then
   return jsonb_build_object('versions',coalesce((select jsonb_agg(jsonb_build_object('version_id',id,'subject_id',subject_id,'status',status,
    'version_number',version_number,'original_filename',original_filename,'detected_format',detected_format,
    'created_at_ist',created_at_ist,'published_at_ist',published_at_ist) order by version_number desc)
    from files where subject_id=sid and student_id is null and status in ('draft','published','superseded')),'[]'));
 elsif op='remove_topic' then
   select subject_id into sid from files where id=fid and student_id is null;
   perform 1 from subjects where id=sid for update;
   update files set status='purging' where id=fid and student_id is null and status in ('draft','published','superseded');
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   return '{"removed_count":1}';
 elsif op='publish' then
   select subject_id into sid from files where id=fid and student_id is null and status in ('draft','superseded');
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   perform 1 from subjects where id=sid for update;
   if not exists(select from files where id=fid and status in ('draft','superseded')) then return '{"error":"STALE_VERSION"}'; end if;
   select id into prev from files where subject_id=sid and status='published';
   if prev is distinct from (p->>'expected')::uuid then return '{"error":"STALE_VERSION"}'; end if;
   update files set status='superseded' where id=prev;
   update files set status='published',published_at_ist=now() where id=fid;
   return jsonb_build_object('version_id',fid,'status','published','published_at',now());
 elsif op='topic' then
   select * into f from files where subject_id=sid and status='published';
   if not found then return '{"error":"NOT_FOUND"}'; end if;
   return jsonb_build_object('version_id',f.id,'original_filename',f.original_filename,'detected_format',f.detected_format,'published_at_ist',f.published_at_ist);
 elsif op='file' then
   select (to_jsonb(v)-'student_id')||jsonb_build_object('subject_name',s.name) into result from current_files v join subjects s on s.id=v.subject_id where v.version_id=fid;
   return coalesce(result,'{"error":"NOT_FOUND"}');
 end if;
 return '{"error":"NOT_FOUND"}';
exception when unique_violation then return '{"error":"DUPLICATE"}';
end $$;
revoke all on function public.classora_classroom from public,anon,authenticated;
grant execute on function public.classora_classroom to service_role;
commit;
