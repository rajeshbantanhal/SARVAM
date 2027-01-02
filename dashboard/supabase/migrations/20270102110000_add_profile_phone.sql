alter table public.sarvam_profiles
  add column if not exists phone text not null default '';

create or replace function public.sarvam_create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sarvam_profiles (id, display_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do update
    set display_name = case
      when public.sarvam_profiles.display_name = ''
      then excluded.display_name
      else public.sarvam_profiles.display_name
    end,
    phone = case
      when public.sarvam_profiles.phone = ''
      then excluded.phone
      else public.sarvam_profiles.phone
    end;

  insert into public.sarvam_user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

update public.sarvam_profiles as profile
set phone = coalesce(auth_user.raw_user_meta_data ->> 'phone', '')
from auth.users as auth_user
where profile.id = auth_user.id
  and profile.phone = '';
