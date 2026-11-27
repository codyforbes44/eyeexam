create type public.app_role as enum ('patient','doctor','admin');
create type public.exam_type as enum ('new_glasses','new_contacts','renewal');
create type public.exam_status as enum ('draft','submitted','in_review','approved','referred');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  date_of_birth date,
  created_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Read own roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Read own or doctor reads profiles" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'doctor')));
create policy "Insert own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  insert into public.user_roles (user_id, role) values (new.id, 'patient');
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  exam_type public.exam_type not null,
  status public.exam_status not null default 'draft',
  health jsonb not null default '{}'::jsonb,
  results jsonb not null default '{}'::jsonb,
  pd_mm numeric(4,1),
  current_rx jsonb,
  current_rx_file text,
  flags text[] not null default '{}',
  reviewer_id uuid,
  doctor_note text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index exams_patient_idx on public.exams (patient_id, created_at desc);
create index exams_status_idx on public.exams (status, submitted_at);
grant select, insert, update on public.exams to authenticated;
grant all on public.exams to service_role;
alter table public.exams enable row level security;

create policy "Patients and doctors read exams" on public.exams for select to authenticated
  using (patient_id = (select auth.uid())
    or ((select public.has_role((select auth.uid()), 'doctor')) and status <> 'draft'));
create policy "Patients create own exams" on public.exams for insert to authenticated
  with check (patient_id = (select auth.uid()) and status in ('draft','submitted'));
create policy "Patients edit drafts, doctors review" on public.exams for update to authenticated
  using ((patient_id = (select auth.uid()) and status = 'draft')
    or ((select public.has_role((select auth.uid()), 'doctor')) and status in ('submitted','in_review')))
  with check ((patient_id = (select auth.uid()) and status in ('draft','submitted'))
    or ((select public.has_role((select auth.uid()), 'doctor')) and status in ('in_review','approved','referred')));

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null unique references public.exams(id) on delete cascade,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  doctor_id uuid not null,
  kind text not null check (kind in ('glasses','contacts')),
  values jsonb not null,
  doctor_name text not null,
  license_number text not null,
  license_state text not null,
  signed_at timestamptz not null default now(),
  expires_at date not null
);
create index prescriptions_patient_idx on public.prescriptions (patient_id);
grant select, insert on public.prescriptions to authenticated;
grant all on public.prescriptions to service_role;
alter table public.prescriptions enable row level security;
create policy "Patients and doctors read prescriptions" on public.prescriptions for select to authenticated
  using (patient_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'doctor')));
create policy "Doctors sign prescriptions" on public.prescriptions for insert to authenticated
  with check (doctor_id = (select auth.uid()) and (select public.has_role((select auth.uid()), 'doctor')));

create policy "Patients upload own rx files" on storage.objects for insert to authenticated
  with check (bucket_id = 'rx-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Patients and doctors read rx files" on storage.objects for select to authenticated
  using (bucket_id = 'rx-uploads' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.has_role((select auth.uid()), 'doctor'))));