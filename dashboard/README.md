# SARVAM dashboard

The `dashboard/` folder is the primary SARVAM application. `apps/web/` remains a
separate starter site and is not used by these commands.

## Run locally

From the repository root:

```powershell
pnpm install
pnpm --dir dashboard install
if (-not (Test-Path dashboard\.env.local)) {
  Copy-Item dashboard\.env.example dashboard\.env.local
}
# Add the two public Supabase values to dashboard\.env.local without overwriting
# any existing environment configuration.
pnpm dev:dashboard
```

Or run the dashboard scripts from `dashboard/` with `pnpm dev`, `pnpm build`,
and `pnpm start`.

Required environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Use the Supabase project URL and publishable key. Never put a service-role key
in a `NEXT_PUBLIC_` variable or in browser code. Keep `.env.local` private.

## Supabase setup

Apply the SQL migration in `supabase/migrations/` through the Supabase CLI or
SQL editor. The migration creates the SARVAM profile, task, event, expense,
preference, document, notification, and workspace-state tables; enables
user-scoped Row Level Security; and creates a private document bucket with
owner-folder policies. It does not reset or delete existing database data.

If a bucket named `sarvam-documents` already exists and is public, make it
private in Supabase Storage before rerunning the migration. The migration
intentionally stops rather than silently changing an existing bucket.

In Supabase Authentication settings, configure the local and production
application URLs as allowed redirect URLs, including:

- `http://localhost:3000/auth/callback`
- `https://YOUR_DEPLOYMENT_HOST/auth/callback`

### Confirmation email delivery

Supabase's built-in email service is for development: it only sends to addresses
in your Supabase organization and is limited to 2 emails per hour. New users
with other addresses will not receive confirmation emails until custom SMTP is
configured.

To enable delivery to users:

1. Choose an SMTP email provider and verify the sending domain with that
   provider. Configure the domain's SPF/DKIM records as instructed by them.
2. In the Supabase project, open **Authentication → SMTP Settings**, enable
   custom SMTP, and enter the provider's SMTP host, port, username, password,
   and a sender address on the verified domain.
3. Confirm the provider account is allowed to send to the intended recipients
   (for example, AWS SES accounts in its sandbox can only send to verified
   addresses).
4. Try signing up with an address outside the Supabase organization and inspect
   Supabase Auth logs and the provider's delivery logs if it does not arrive.

The app sends confirmation links to `/auth/callback`; keep that path in the
project's allowed redirect URLs above. SMTP credentials belong only in
Supabase's SMTP settings, never in browser environment variables. The signup
page also offers a resend action, but a successful resend request does not
guarantee email delivery.

For Vercel, set the same two public variables listed above in the project
environment settings. Do not commit `.env.local`.

## Data behavior

Workspace state is stored in a user-owned Supabase row when the migration is
applied. A per-user LocalStorage cache remains available. Existing unscoped
`sarvam-demo-v1` data is never auto-assigned to an account; the signed-in user
must explicitly choose to import it, and the original key is retained.

Document files are private, limited to 10 MB, and available only through
short-lived signed URLs. The assistant is a local rules-based demo and does not
send user data to an AI provider.

The separate `apps/web/` starter has not been modified.
