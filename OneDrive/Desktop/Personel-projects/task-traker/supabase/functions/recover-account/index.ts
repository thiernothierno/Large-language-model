import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const jsonResponse = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const hashEmail = async (value: string, secret: string) => {
  // Keyed hashes let the rate-limit table avoid storing recovery addresses in plain text.
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse(405, { error: 'Method not allowed.' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  const recoveryCodePepper = Deno.env.get('RECOVERY_CODE_PEPPER')
  const emailFrom = Deno.env.get('EMAIL_FROM')
  const origin = Deno.env.get('APP_ORIGIN')
  if (!supabaseUrl || !serviceRoleKey || !resendApiKey || !recoveryCodePepper || !emailFrom || !origin) {
    console.error('Account recovery function is missing required configuration.')
    return jsonResponse(500, { error: 'Account recovery is not configured. Contact the app administrator.' })
  }

  let body: { recoveryEmail?: string }
  try {
    body = await request.json()
  } catch {
    return jsonResponse(400, { error: 'Invalid request.' })
  }
  const email = body.recoveryEmail?.trim().toLowerCase()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(400, { error: 'Enter a valid recovery email address.' })
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  // Always return the same public response to avoid revealing whether an address has an account.
  const genericMessage = 'If that address is registered as a verified recovery email, instructions will be sent shortly.'
  const emailHash = await hashEmail(email, recoveryCodePepper)
  const { data: requestAllowed, error: rateLimitError } = await admin
    .rpc('claim_account_recovery_request', { p_recovery_email_hash: emailHash })
  if (rateLimitError) {
    console.error('Unable to apply account recovery rate limit.', rateLimitError)
    return jsonResponse(500, { error: 'Could not process recovery. Please try again later.' })
  }
  if (!requestAllowed) {
    return jsonResponse(200, { message: genericMessage })
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('user_id')
    .eq('recovery_email', email)
    .not('recovery_email_verified_at', 'is', null)
    .maybeSingle()
  if (profileError) {
    console.error('Unable to look up recovery contact.', profileError)
    return jsonResponse(500, { error: 'Could not process recovery. Please try again later.' })
  }
  if (!profile) return jsonResponse(200, { message: genericMessage })

  const { data: userResult, error: userError } = await admin.auth.admin.getUserById(profile.user_id)
  if (userError || !userResult.user?.email) {
    console.error('Unable to find account for recovery contact.', userError)
    return jsonResponse(200, { message: genericMessage })
  }
  const { data: linkResult, error: linkError } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: userResult.user.email,
    options: { redirectTo: `${origin}/reset-password` },
  })
  const recoveryLink = linkResult?.properties?.action_link
  if (linkError || !recoveryLink) {
    console.error('Unable to generate password recovery link.', linkError)
    return jsonResponse(200, { message: genericMessage })
  }

  const mailResponse = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: emailFrom,
      to: [email],
      subject: 'Recover your task tracker account',
      text: `Use this secure link to recover your account and reset your password: ${recoveryLink}\n\nIf you did not request this, you can ignore this message.`,
    }),
  })
  if (!mailResponse.ok) {
    const detail = await mailResponse.text()
    console.error('Account recovery email delivery failed.', detail)
    return jsonResponse(200, { message: genericMessage })
  }
  return jsonResponse(200, { message: genericMessage })
})
