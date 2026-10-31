/**
 * db.js — Re-exports the Supabase client for use in controllers and services.
 *
 * Instead of Mongoose model classes, we use the Supabase client directly
 * with table names. This keeps each controller thin and testable.
 */
const { supabase } = require('../config/database')
module.exports = { supabase }
