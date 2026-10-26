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

const signValue = async (value: string, secret: string) => {
  // HMAC prevents a leaked database hash from being used to test six-digit codes offline.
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

  const authorization = request.headers.get('Authorization')
  if (!authorization) return jsonResponse(401, { error: 'Sign in to manage your recovery email.' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  const recoveryCodePepper = Deno.env.get('RECOVERY_CODE_PEPPER')
  const emailFrom = Deno.env.get('EMAIL_FROM')
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !resendApiKey || !recoveryCodePepper || !emailFrom) {
    console.error('Recovery email function is missing required configuration.')
    return jsonResponse(500, { error: 'Recovery email is not configured. Contact the app administrator.' })
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
  const { data: { user }, error: userError } = await userClient.auth.getUser()
  if (userError || !user) return jsonResponse(401, { error: 'Please sign in again.' })

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  // Use the caller's verified JWT to identify the owner before any admin-only database operation.
  let body: { action?: string; email?: string; code?: string }
  try {
    body = await request.json()
  } catch {
    return jsonResponse(400, { error: 'Invalid request.' })
  }

  const email = body.email?.trim().toLowerCase()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(400, { error: 'Enter a valid recovery email address.' })
  }

  if (body.action === 'send-code') {
    const { data: claimed, error: claimedError } = await admin
      .from('profiles')
      .select('user_id')
      .eq('recovery_email', email)
      .not('recovery_email_verified_at', 'is', null)
      .maybeSingle()
    if (claimedError) {
      console.error('Unable to check recovery email availability.', claimedError)
      return jsonResponse(500, { error: 'Could not verify that address is available.' })
    }
    if (claimed && claimed.user_id !== user.id) {
      return jsonResponse(400, { error: 'That recovery email is already in use.' })
    }
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
    const { data: challengeStarted, error: challengeError } = await admin
      .rpc('start_recovery_email_challenge', {
        p_user_id: user.id,
        p_recovery_email: email,
        p_code_hash: await signValue(`${user.id}:${code}`, recoveryCodePepper),
      })
    if (challengeError) {
      console.error('Unable to create recovery email challenge.', challengeError)
      return jsonResponse(500, { error: 'Could not start email verification. Please try again.' })
    }
    if (!challengeStarted) {
      return jsonResponse(429, { error: 'Please wait a minute before requesting another code.' })
    }

    const mailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: emailFrom,
        to: [email],
        subject: 'Verify your task tracker recovery email',
        text: `Your verification code is ${code}. It expires in 10 minutes.`,
      }),
    })
    if (!mailResponse.ok) {
      const detail = await mailResponse.text()
      console.error('Recovery email delivery failed.', detail)
      const { error: cleanupError } = await admin
        .from('recovery_email_challenges')
        .delete()
        .eq('user_id', user.id)
      if (cleanupError) console.error('Unable to clean up failed recovery email challenge.', cleanupError)
      return jsonResponse(502, { error: 'Could not send the verification email. Please try again later.' })
    }
    return jsonResponse(200, { message: 'Verification code sent.' })
  }

  if (body.action === 'verify-code') {
    if (!body.code || !/^\d{6}$/.test(body.code)) {
      return jsonResponse(400, { error: 'Enter the six-digit verification code.' })
    }
    const { data: verificationResult, error: verificationError } = await admin
      .rpc('verify_recovery_email_challenge', {
        p_user_id: user.id,
        p_recovery_email: email,
        p_code_hash: await signValue(`${user.id}:${body.code}`, recoveryCodePepper),
      })
    if (verificationError) {
      console.error('Unable to verify recovery email challenge.', verificationError)
      return jsonResponse(500, { error: 'Could not verify that code. Please try again.' })
    }
    if (verificationResult === 'verified') {
      return jsonResponse(200, { message: 'Recovery email verified.' })
    }
    if (verificationResult === 'already_in_use') {
      return jsonResponse(400, { error: 'That recovery email is already in use.' })
    }
    if (verificationResult === 'incorrect') {
      return jsonResponse(400, { error: 'That code is incorrect.' })
    }
    return jsonResponse(400, { error: 'That code is invalid or expired. Request a new one.' })
  }

  return jsonResponse(400, { error: 'Unknown recovery email action.' })
})
