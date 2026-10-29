create or replace function public.prevent_past_task_schedule_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    old.date < current_date
    or new.date < current_date
  ) and (
    new.date is distinct from old.date
    or new.start_time is distinct from old.start_time
    or new.end_time is distinct from old.end_time
    or new.description is distinct from old.description
  ) then
    raise exception 'Past task schedules cannot be changed.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger prevent_past_task_schedule_changes
  before update on public.tasks
  for each row
  execute function public.prevent_past_task_schedule_changes();
