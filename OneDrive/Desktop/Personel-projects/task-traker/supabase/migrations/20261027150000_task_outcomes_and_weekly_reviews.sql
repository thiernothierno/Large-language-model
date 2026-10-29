-- Adds task outcomes/reflections and private per-user weekly adjustments.
alter table public.tasks
  add column outcome text,
  add column completed_at timestamptz,
  add column reflection_reason text,
  add column reflection_note text;

update public.tasks
  set outcome = 'completed'
  where completed = true;

alter table public.tasks
  add constraint tasks_outcome_valid
    check (outcome is null or outcome in ('completed', 'missed', 'skipped')),
  add constraint tasks_outcome_matches_completion
    check (
      (completed and outcome is not distinct from 'completed')
      or (not completed and (outcome is null or outcome in ('missed', 'skipped')))
    ),
  add constraint tasks_completed_at_matches_outcome
    check (completed_at is null or outcome is not distinct from 'completed'),
  add constraint tasks_reflection_reason_valid
    check (
      reflection_reason is null
      or reflection_reason in (
        'underestimated_time',
        'low_energy',
        'unexpected_interruption',
        'task_too_large',
        'other'
      )
    ),
  add constraint tasks_reflection_only_for_unfinished
    check (
      (outcome is not null and outcome in ('missed', 'skipped'))
      or (reflection_reason is null and reflection_note is null)
    ),
  add constraint tasks_reflection_note_not_blank
    check (
      reflection_note is null
      or length(trim(reflection_note)) between 1 and 500
    );

create table public.weekly_reviews (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  adjustment text not null check (length(trim(adjustment)) between 1 and 500),
  primary key (user_id, week_start)
);

alter table public.weekly_reviews enable row level security;

create policy "Users can read their own weekly reviews"
  on public.weekly_reviews for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own weekly reviews"
  on public.weekly_reviews for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own weekly reviews"
  on public.weekly_reviews for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own weekly reviews"
  on public.weekly_reviews for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.weekly_reviews to authenticated;
