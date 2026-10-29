# Task Tracker

Task Tracker is a responsive web app for planning and managing personal tasks. Users create an account, schedule tasks, track completion, and access their schedule from different browsers or devices. Authentication and task data are powered by Supabase.

## Features

- **Email and password accounts:** Sign up, confirm the login email, sign in, and log out using Supabase Auth.
- **Private task lists:** Tasks are stored in Supabase Postgres. Row-level security (RLS) policies restrict each signed-in user to their own tasks.
- **Create and edit tasks:** Set a task description, a date today or later, and start/end times in 15-minute increments. A task's schedule becomes read-only after its date passes, though its outcome and reflection can still be updated.
- **Schedule conflict warnings:** The form identifies time overlaps with other unfinished tasks on the same date. Overlaps are warnings, not blockers, so intentional overlaps can still be saved.
- **Completion tracking:** Mark a task complete or reopen it. Completion status is saved with the task.
- **Outcome and reflection tracking:** Record due tasks as missed or skipped, then optionally note why. Future tasks are never counted as unfinished in weekly results.
- **Weekly review:** Compare due-task completion rates and patterns by day or reason, expand daily summaries for more detail, then save one small adjustment for the week ahead.
- **Schedule views:** Browse one Monday–Sunday week at a time, collapse or expand tasks by day, and filter that week by **All**, **Today**, **Upcoming**, or **Completed**. Tasks are sorted by date and start time.
- **Safer task management:** Deleting a task requires confirmation. The app shows a status message after successful changes and an error if a request fails.
- **Password recovery:** Request a reset link at the login email. The link returns to the app so the user can set a new password.
- **Forgotten login email recovery:** Signed-in users can add and verify a second email address in **Account** settings. If they later forget their login email, they can request recovery instructions at that verified address.
- **Legacy task import:** Tasks saved by the older browser-only version can be explicitly imported into the currently signed-in account.
- **Responsive interface:** The task list and forms adapt to desktop and mobile screens.

## Technology

- React 19 and Vite
- React Router
- Supabase Auth, Postgres, and Edge Functions
- Resend for delivery of secondary recovery-email verification and recovery messages

## Key concepts

- **Frontend:** The part of the app that runs in the user's browser: screens, buttons, forms, and task views. In this project, React builds the interface and Vite runs the development server and produces the deployable files.
- **Backend:** The trusted services that handle accounts, permissions, and shared data. This app uses Supabase services instead of a custom Node server.
- **Authentication (Auth):** Checking who a user is when they sign in. Supabase Auth stores accounts and verifies email/password credentials; the app does not store passwords itself.
- **Database:** The organized online storage for app data. Supabase uses PostgreSQL (often called Postgres); each task is stored as a row in the `public.tasks` table.
- **Row-level security (RLS):** Database rules that decide which rows each request may read or change. The task policies compare a task's `user_id` with the ID of the signed-in user, so a user cannot access another user's task just by changing the frontend.
- **Database migration:** A versioned SQL setup script that creates or changes database objects such as tables, indexes, functions, triggers, and RLS policies. This project's migration is the schema setup; it does not add sample tasks or return task rows.
- **SQL query:** Instructions written in SQL for the database to execute. In Supabase SQL Editor, a “new query” is a blank editor where you paste SQL and choose **Run**. A migration that only creates objects normally reports success with “No rows returned”; that is expected because it is not a data-reading `SELECT`.
- **Project reference and Project URL:** The reference identifies a Supabase project. The API **Project URL** (for example, `https://project-ref.supabase.co`) tells the frontend where to send requests. The URL and public key in `.env.local` must come from the same project.
- **Environment variable:** A setting supplied to the app at run/build time rather than written directly in source code. Vite exposes variables prefixed with `VITE_` to the browser, so only public values belong in those variables.
- **Public anon/publishable key:** The key the frontend uses to identify the Supabase project. It is designed to be visible in the browser; it does not replace RLS or grant unrestricted access.
- **Service-role key:** A powerful server-side Supabase key that bypasses RLS. It must never be used in frontend code, committed files, `.env.local`, or a `VITE_` variable. Supabase provides it to deployed Edge Functions as a server-side secret.
- **Edge Function:** A small backend program hosted by Supabase that runs outside the browser. This app uses functions to send recovery email and perform privileged account recovery operations without exposing server secrets to users.
- **SMTP and email sender:** SMTP is a standard way for a service to deliver email. Supabase Auth uses email delivery for signup confirmation and password resets. Resend is the configured email provider used by the app's recovery Edge Functions.
- **Recovery email:** A second email address, separate from the login email, that a signed-in user verifies. It gives the app a safe destination for recovery instructions if the login address is forgotten.
- **Rate limiting:** Restricting how frequently an action can be requested. The recovery flow applies limits to slow repeated verification or account-recovery requests.

## Requirements

- Node.js compatible with the versions required by Vite 8
- npm
- A Supabase project
- Supabase CLI for database migrations and Edge Function deployment
- A Resend account and verified sending domain for the secondary recovery-email feature

## Run locally

1. Clone the repository and open a terminal in the `task-traker` project folder.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Create `.env.local` in the project root with the project URL and **public** anon/publishable key from your Supabase project:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
   ```

   Replace both example values with the corresponding values from the same Supabase project. Do not add the service-role key to this file. Vite exposes `VITE_` variables to browser code. `.env.local` is ignored by Git so local project settings are not committed.

4. Set up the database and authentication as described below.
5. Start the development server:

   ```sh
   npm run dev
   ```

   Open the local URL printed by Vite. Restart the dev server after changing `.env.local`.

## Supabase setup

### 1. Configure Supabase Auth

In the Supabase Dashboard for the same project used in `.env.local`:

1. Enable email/password sign-in.
2. Configure email confirmation and SMTP/email delivery for account confirmation and password reset messages.
3. Add the local development URL and deployed app URL to **Authentication → URL Configuration → Redirect URLs**. Include the app's `/reset-password` URL, for example `http://localhost:5173/reset-password` and `https://your-domain.example/reset-password`.

### 2. Create the database tables and policies

The migrations in [`supabase/migrations/`](./supabase/migrations/) create:

- `public.tasks` for task data, outcomes, completion timestamps, and optional reflections.
- `public.weekly_reviews` for per-user weekly adjustments.
- `public.profiles` for verified recovery email addresses.
- Private supporting tables and database functions for recovery challenges and rate limiting.
- RLS policies that scope task and weekly review reads and writes to the authenticated user's ID.
- A trigger that creates a profile row when Supabase creates a new user.

Apply migrations with the Supabase CLI:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Alternatively, open **SQL Editor** in the Supabase Dashboard, create a new SQL query, and run the migration files in timestamp order, one at a time. The migrations create database objects; it is normal for them to report success without returning any rows.

Use **one** method for a given setup: either apply migrations with the CLI or run them in the Dashboard. Do not rerun migrations that have already been applied.

### 3. Set up account recovery email delivery

The ordinary **Forgot password?** flow uses Supabase Auth email delivery. The separate forgotten-login-email feature needs server-side Edge Functions and Resend:

1. Verify a sending domain with Resend and choose a sender address on that domain. This proves you control the domain and allows Resend to send email using that address.
2. Set the following Edge Function secrets in Supabase. Do not put these values in `.env.local` or frontend source:

   ```sh
   supabase secrets set RESEND_API_KEY=YOUR_RESEND_API_KEY RECOVERY_CODE_PEPPER=YOUR_LONG_RANDOM_SECRET EMAIL_FROM="Task Tracker <no-reply@your-domain.example>" APP_ORIGIN=https://your-domain.example
   ```

   `RECOVERY_CODE_PEPPER` is a long random server-only secret used to create a keyed hash of verification codes; it helps protect codes if the database is read by an unauthorized party. For local development, set `APP_ORIGIN` to the local Vite origin, usually `http://localhost:5173`. The Supabase Edge Function runtime provides its Supabase URL and server-side service-role key; never expose a service-role key to the browser.

3. Deploy the functions:

   ```sh
   supabase functions deploy manage-recovery-email
   supabase functions deploy recover-account
   ```

The function configuration is in [`supabase/config.toml`](./supabase/config.toml). `recover-account` accepts unauthenticated recovery requests and responds generically so that callers cannot use it to discover whether an email is associated with an account. Recovery codes expire after 10 minutes, have limited attempts, and are rate-limited.

### 4. Create an account and verify a recovery email

1. Sign up in the app and confirm the login email if email confirmation is enabled.
2. Sign in, open **Account**, and add a second email address that you can access.
3. Enter the verification code sent to that address. It becomes the recovery contact only after verification.

The recovery email is optional. Without one, users can reset their password only if they know their login email.

## Using the app

### Plan a task

Choose **Add a task**, then enter a date, start time, end time, and description. The end time must be later than the start time. Time fields support 15-minute increments. If the task overlaps another unfinished task on the same date, the form names the conflicting task; save anyway if the overlap is intentional.

### Find and manage tasks

- **All** shows every task.
- **Today** shows unfinished tasks scheduled for today.
- **Upcoming** shows unfinished tasks with a future date.
- **Completed** shows completed tasks.

Tasks are ordered by date, then start time. Use the checkbox to mark a task complete or reopen it. **Edit** changes its details. **Delete** asks for confirmation before removing it. Changes are saved to the signed-in user's Supabase account.

For tasks scheduled today or earlier, choose **Review outcome** to mark it missed or skipped and optionally record a reason and note. Outcomes are user-entered; the app does not automatically mark overdue tasks as missed. The **Weekly review** summarizes only tasks from the selected week whose dates are today or earlier, compares completion by day and reason, and lets you save one adjustment for that week.

### Recover an account

- If you remember your login email, choose **Forgot password?** on the sign-in screen and follow the reset link sent by Supabase.
- If you forgot your login email, choose **Forgot login email?** and enter the verified recovery email. If it matches an account, recovery instructions are sent to that address.
- If you still have a valid password-recovery link, set a new password on the page it opens.

## Development commands

Run these from the project directory:

```sh
npm run dev      # Start Vite in development mode
npm run lint     # Run Oxlint
npm run build    # Create a production build in dist/
npm run preview  # Preview the production build locally
```

For a static deployment, build with `npm run build` and publish `dist/`. Configure the hosting provider to serve `index.html` for app routes such as `/reset-password`, and add the deployed origin and reset route to the Supabase Auth redirect allowlist and `APP_ORIGIN`.

## Troubleshooting

- **“Failed to fetch”:** Check internet/VPN access, confirm the Supabase project is active, verify that `VITE_SUPABASE_URL` is the exact Project URL, confirm the public anon/publishable key is from that project, and restart Vite after editing `.env.local`.
- **“Could not find the table `public.tasks` in the schema cache”:** Apply the migration to the same Supabase project as the frontend URL. If the table exists already, refresh the PostgREST schema cache with `NOTIFY pgrst, 'reload schema';` in the SQL Editor.
- **Signup or confirmation email does not arrive:** Check Supabase Auth email/SMTP settings and spam folders. Confirm the allowed redirect URLs include the current app origin.
- **Recovery email functions fail:** Confirm both functions are deployed, the migration is applied, the Resend sender domain is verified, and the required Edge Function secrets are set.
- **Old local tasks are missing:** Sign in on the browser that contains those tasks. The app offers to import them; they are not automatically associated with an account. Keep the browser open until the import succeeds.

## Security notes

- Only the Supabase **public anon/publishable key** belongs in `VITE_SUPABASE_ANON_KEY`. It is expected to be visible in the frontend; RLS is what protects database rows.
- Never expose the Supabase service-role key, Resend API key, or recovery-code pepper in frontend code, a `VITE_` variable, or a committed file. Store server secrets in Supabase Edge Function secrets.
- Do not disable RLS on user data tables. The app relies on RLS for per-user task isolation.
- A secondary recovery email must be verified before it can be used to recover an account.

## Conclusion

Task Tracker brings scheduling, completion tracking, and account-based task storage together in one app. To use it securely, configure Supabase, apply the database migration, and keep server-only secrets out of the frontend. Once setup is complete, users can manage their tasks across sessions and access them from different devices.
