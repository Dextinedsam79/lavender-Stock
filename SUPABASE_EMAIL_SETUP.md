# Setting Up Invite Emails in Supabase

To actually send an email to a user when an admin invites them to an organization, you have two primary options in Supabase.

## Option 1: Custom SMTP Integration (Easiest)

Supabase Auth has built-in email sending capabilities for Signups, Password Resets, and Magic Links. By default, it uses a generic rate-limited server. You can configure your own SMTP server (like SendGrid, Resend, AWS SES) to handle these.

However, Supabase Auth *does not* natively have an "Organization Invite" email template in its standard dashboard settings unless you are using `supabase.auth.admin.inviteUserByEmail`.

### Using `admin.inviteUserByEmail` via Edge Functions
To send an actual "You have been invited" email utilizing Supabase Auth's built-in invite template, you need to call the Admin API from a secure backend environment (Edge Function).

1. **Configure Custom SMTP:**
   - Go to **Project Settings -> Authentication -> SMTP** in your Supabase Dashboard.
   - Enter your SMTP details (e.g., from Resend or SendGrid).
   - Customize your "Invite User" email template under **Authentication -> Email Templates**.

2. **Create a Supabase Edge Function:**
   - Install Supabase CLI: `npm i -g supabase`
   - Run `supabase init` (if not done already)
   - Create the function: `supabase functions new invite-user`
   - In `supabase/functions/invite-user/index.ts`, write logic to check if the caller is an admin, and then use the `SERVICE_ROLE_KEY` to invite the user:
   ```typescript
   import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
   import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

   serve(async (req) => {
     // Validate JWT of caller to ensure they are an admin
     const authHeader = req.headers.get('Authorization')!
     const supabaseClient = createClient(
       Deno.env.get('SUPABASE_URL') ?? '',
       Deno.env.get('SUPABASE_ANON_KEY') ?? '',
       { global: { headers: { Authorization: authHeader } } }
     )
     
     // Note: Real implementation needs to verify they are an Admin in organization_members.
     
     // Use Service Role to actually send the invite email
     const supabaseAdmin = createClient(
       Deno.env.get('SUPABASE_URL') ?? '',
       Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
     )

     const { email, orgId } = await req.json()
     
     const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(
       email,
       { data: { org_id: orgId, role: 'user' } }
     )

     return new Response(JSON.stringify({ data, error }), { headers: { "Content-Type": "application/json" } })
   })
   ```
   - Deploy the function: `supabase functions deploy invite-user`

---

## Option 2: Database Webhooks (No Edge Functions required)

If you just want to use the `public.organization_invites` table approach (as configured in the MVP SQL script), you can use a Database Webhook to trigger an email whenever a row is inserted.

1. **Create an account** on Resend, SendGrid, or another email provider.
2. **Go to Database -> Webhooks** in your Supabase Dashboard.
3. **Create a new Webhook**:
   - **Table:** `organization_invites`
   - **Events:** `INSERT`
   - **Type:** HTTP Request
   - **Method:** `POST`
   - **URL:** The API URL of your email provider (e.g., `https://api.resend.com/emails`)
   - **HTTP Headers:** Add your Authorization header (e.g., `Bearer YOUR_API_KEY`).
   - **HTTP Body:** Format the JSON payload dynamically based on the inserted record to send a nice email.

```json
{
  "from": "onboarding@yourdomain.com",
  "to": ["{{record.email}}"],
  "subject": "You've been invited to LavenderStock!",
  "html": "<p>You have been invited to join an organization. <a href='https://your-app-url.com/auth'>Sign up here</a> with this email address to accept the invite.</p>"
}
```

### Recommendation
For the MVP, using the **Database Webhooks** (Option 2) is significantly faster and requires no external code or Edge Functions. When an admin adds a user to `organization_invites`, the webhook fires off an email to let them know. When they sign up, the database trigger handles linking them automatically.
