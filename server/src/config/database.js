/**
 * database.js — Supabase client configuration.
 *
 * We use the SERVICE ROLE KEY on the backend only — it bypasses Row Level
 * Security and should NEVER be sent to the browser or committed to Git.
 *
 * The ANON KEY is for frontend clients (not used here).
 */
require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[DB] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment variables.')
  console.error('[DB] Copy .env.example to .env and fill in your Supabase credentials.')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

/**
 * Verify the Supabase connection by running a lightweight query.
 */
async function connectDB() {
  try {
    const { error } = await supabase.from('vehicles').select('id').limit(1)
    if (error) throw error
    console.log('[DB] Connected to Supabase PostgreSQL')
  } catch (err) {
    console.error('[DB] Supabase connection check failed:', err.message)
    console.error('[DB] Make sure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are correct and the schema has been applied.')
    process.exit(1)
  }
}

module.exports = { supabase, connectDB }
