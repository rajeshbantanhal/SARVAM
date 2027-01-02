create table if not exists public.sarvam_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sarvam_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '',
  due_at date,
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'completed')),
  category text not null default 'personal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sarvam_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  category text not null default 'personal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);

create table if not exists public.sarvam_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '',
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'INR'
    check (currency ~ '^[A-Z]{3}$'),
  category text not null default 'other',
  payment_method text not null default 'unknown',
  incurred_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sarvam_user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system'
    check (theme in ('light', 'dark', 'system')),
  notification_preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(notification_preferences) = 'object'),
  legacy_imported_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.sarvam_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  category text not null default 'uncategorized',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sarvam_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  scheduled_for timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sarvam_workspace_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null default
    '{"name":"","tasks":[],"expenses":[],"events":[]}'::jsonb
    check (jsonb_typeof(payload) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

create index if not exists sarvam_tasks_user_due_idx
  on public.sarvam_tasks (user_id, due_at);
create index if not exists sarvam_tasks_user_status_idx
  on public.sarvam_tasks (user_id, status);
create index if not exists sarvam_events_user_start_idx
  on public.sarvam_events (user_id, starts_at);
create index if not exists sarvam_expenses_user_date_idx
  on public.sarvam_expenses (user_id, incurred_on desc);
create index if not exists sarvam_documents_user_name_idx
  on public.sarvam_documents (user_id, file_name);
create index if not exists sarvam_notifications_user_schedule_idx
  on public.sarvam_notifications (user_id, scheduled_for);

create or replace function public.sarvam_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.sarvam_create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sarvam_profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;

  insert into public.sarvam_user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists sarvam_profiles_set_updated_at
  on public.sarvam_profiles;
create trigger sarvam_profiles_set_updated_at
  before update on public.sarvam_profiles
  for each row execute function public.sarvam_set_updated_at();

drop trigger if exists sarvam_tasks_set_updated_at
  on public.sarvam_tasks;
create trigger sarvam_tasks_set_updated_at
  before update on public.sarvam_tasks
  for each row execute function public.sarvam_set_updated_at();

drop trigger if exists sarvam_events_set_updated_at
  on public.sarvam_events;
create trigger sarvam_events_set_updated_at
  before update on public.sarvam_events
  for each row execute function public.sarvam_set_updated_at();

drop trigger if exists sarvam_expenses_set_updated_at
  on public.sarvam_expenses;
create trigger sarvam_expenses_set_updated_at
  before update on public.sarvam_expenses
  for each row execute function public.sarvam_set_updated_at();

drop trigger if exists sarvam_user_preferences_set_updated_at
  on public.sarvam_user_preferences;
create trigger sarvam_user_preferences_set_updated_at
  before update on public.sarvam_user_preferences
  for each row execute function public.sarvam_set_updated_at();

drop trigger if exists sarvam_documents_set_updated_at
  on public.sarvam_documents;
create trigger sarvam_documents_set_updated_at
  before update on public.sarvam_documents
  for each row execute function public.sarvam_set_updated_at();

drop trigger if exists sarvam_workspace_state_set_updated_at
  on public.sarvam_workspace_state;
create trigger sarvam_workspace_state_set_updated_at
  before update on public.sarvam_workspace_state
  for each row execute function public.sarvam_set_updated_at();

drop trigger if exists sarvam_auth_user_created
  on auth.users;
create trigger sarvam_auth_user_created
  after insert on auth.users
  for each row execute function public.sarvam_create_profile();

alter table public.sarvam_profiles enable row level security;
alter table public.sarvam_tasks enable row level security;
alter table public.sarvam_events enable row level security;
alter table public.sarvam_expenses enable row level security;
alter table public.sarvam_user_preferences enable row level security;
alter table public.sarvam_documents enable row level security;
alter table public.sarvam_notifications enable row level security;
alter table public.sarvam_workspace_state enable row level security;

grant select, insert, update, delete on
  public.sarvam_profiles,
  public.sarvam_tasks,
  public.sarvam_events,
  public.sarvam_expenses,
  public.sarvam_user_preferences,
  public.sarvam_documents,
  public.sarvam_notifications,
  public.sarvam_workspace_state
to authenticated;

drop policy if exists sarvam_profiles_select_own on public.sarvam_profiles;
create policy sarvam_profiles_select_own on public.sarvam_profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists sarvam_profiles_insert_own on public.sarvam_profiles;
create policy sarvam_profiles_insert_own on public.sarvam_profiles
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists sarvam_profiles_update_own on public.sarvam_profiles;
create policy sarvam_profiles_update_own on public.sarvam_profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists sarvam_tasks_owner_all on public.sarvam_tasks;
create policy sarvam_tasks_owner_all on public.sarvam_tasks
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists sarvam_events_owner_all on public.sarvam_events;
create policy sarvam_events_owner_all on public.sarvam_events
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists sarvam_expenses_owner_all on public.sarvam_expenses;
create policy sarvam_expenses_owner_all on public.sarvam_expenses
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists sarvam_preferences_owner_all
  on public.sarvam_user_preferences;
create policy sarvam_preferences_owner_all
  on public.sarvam_user_preferences
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists sarvam_documents_owner_all on public.sarvam_documents;
create policy sarvam_documents_owner_all on public.sarvam_documents
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists sarvam_notifications_owner_all
  on public.sarvam_notifications;
create policy sarvam_notifications_owner_all
  on public.sarvam_notifications
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists sarvam_workspace_state_owner_all
  on public.sarvam_workspace_state;
create policy sarvam_workspace_state_owner_all
  on public.sarvam_workspace_state
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sarvam-documents',
  'sarvam-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

do $$
begin
  if exists (
    select 1 from storage.buckets
    where id = 'sarvam-documents' and public
  ) then
    raise exception
      'The sarvam-documents bucket already exists and is public. Make it private in Supabase Storage, then rerun this migration.';
  end if;
end;
$$;

drop policy if exists sarvam_documents_storage_select_own
  on storage.objects;
create policy sarvam_documents_storage_select_own
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sarvam-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists sarvam_documents_storage_insert_own
  on storage.objects;
create policy sarvam_documents_storage_insert_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sarvam-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists sarvam_documents_storage_update_own
  on storage.objects;
create policy sarvam_documents_storage_update_own
  on storage.objects for update to authenticated
  using (
    bucket_id = 'sarvam-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'sarvam-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists sarvam_documents_storage_delete_own
  on storage.objects;
create policy sarvam_documents_storage_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sarvam-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
