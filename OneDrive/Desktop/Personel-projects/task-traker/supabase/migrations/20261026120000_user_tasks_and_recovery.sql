create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  recovery_email text,
  recovery_email_verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint profiles_recovery_email_lowercase
    check (recovery_email is null or recovery_email = lower(trim(recovery_email)))
);

create unique index profiles_verified_recovery_email_unique
  on public.profiles (recovery_email)
  where recovery_email_verified_at is not null;

alter table public.profiles enable row level security;

-- A user may read only their own profile; recovery writes are performed by trusted server functions.
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  description text not null check (length(trim(description)) > 0),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint tasks_end_after_start check (end_time > start_time)
);

create index tasks_user_date_start_idx
  on public.tasks (user_id, date, start_time);

alter table public.tasks enable row level security;

-- Enforce ownership in Postgres so changing a client request cannot expose another user's tasks.
create policy "Users can read their own tasks"
  on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own tasks"
  on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own tasks"
  on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own tasks"
  on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.recovery_email_challenges (
  user_id uuid primary key references auth.users (id) on delete cascade,
  recovery_email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  last_sent_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts between 0 and 5)
);

alter table public.recovery_email_challenges enable row level security;

create or replace function public.start_recovery_email_challenge(
  p_user_id uuid,
  p_recovery_email text,
  p_code_hash text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The conditional upsert makes the per-user resend limit atomic under concurrent requests.
  insert into public.recovery_email_challenges (
    user_id,
    recovery_email,
    code_hash,
    expires_at,
    last_sent_at,
    attempts
  )
  values (
    p_user_id,
    p_recovery_email,
    p_code_hash,
    now() + interval '10 minutes',
    now(),
    0
  )
  on conflict (user_id)
  do update set
    recovery_email = excluded.recovery_email,
    code_hash = excluded.code_hash,
    expires_at = excluded.expires_at,
    last_sent_at = excluded.last_sent_at,
    attempts = 0
  where public.recovery_email_challenges.last_sent_at <= now() - interval '1 minute';
  return found;
end;
$$;

-- Revoke client RPC access; only the trusted Edge Functions use these recovery routines.
revoke all on function public.start_recovery_email_challenge(uuid, text, text) from public, anon, authenticated;
grant execute on function public.start_recovery_email_challenge(uuid, text, text) to service_role;

create or replace function public.verify_recovery_email_challenge(
  p_user_id uuid,
  p_recovery_email text,
  p_code_hash text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  challenge public.recovery_email_challenges%rowtype;
begin
  -- Lock the challenge while validating and consuming it to prevent parallel code guesses.
  select *
    into challenge
    from public.recovery_email_challenges
    where user_id = p_user_id
    for update;

  if not found
    or challenge.recovery_email <> p_recovery_email
    or challenge.expires_at <= now()
    or challenge.attempts >= 5 then
    return 'invalid';
  end if;

  if challenge.code_hash <> p_code_hash then
    update public.recovery_email_challenges
      set attempts = attempts + 1
      where user_id = p_user_id;
    return 'incorrect';
  end if;

  update public.profiles
    set recovery_email = p_recovery_email,
        recovery_email_verified_at = now()
    where user_id = p_user_id;
  delete from public.recovery_email_challenges where user_id = p_user_id;
  return 'verified';
exception
  when unique_violation then
    return 'already_in_use';
end;
$$;

revoke all on function public.verify_recovery_email_challenge(uuid, text, text) from public, anon, authenticated;
grant execute on function public.verify_recovery_email_challenge(uuid, text, text) to service_role;

create table public.account_recovery_requests (
  recovery_email_hash text primary key,
  last_requested_at timestamptz not null default now()
);

alter table public.account_recovery_requests enable row level security;

create or replace function public.claim_account_recovery_request(p_recovery_email_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Claim the cooldown in one statement so concurrent recovery requests cannot bypass it.
  insert into public.account_recovery_requests (recovery_email_hash)
  values (p_recovery_email_hash)
  on conflict (recovery_email_hash)
  do update set last_requested_at = now()
  where public.account_recovery_requests.last_requested_at <= now() - interval '1 minute';
  return found;
end;
$$;

revoke all on function public.claim_account_recovery_request(text) from public, anon, authenticated;
grant execute on function public.claim_account_recovery_request(text) to service_role;

grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, update on public.profiles to service_role;
grant select, insert, update, delete
  on public.recovery_email_challenges, public.account_recovery_requests
  to service_role;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created_create_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();
