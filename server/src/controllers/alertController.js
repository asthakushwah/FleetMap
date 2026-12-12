/**
 * alertController.js — Persistent alert management workflow backed by Supabase.
 */
const { supabase } = require('../models/db')
const { fromDbAlert } = require('../services/alertService')
const sseService = require('../services/sseService')

function getRangeStartISO(range) {
  if (!range || range === 'all') return null
  const now = new Date()
  const from = new Date()
  if (range === 'today') {
    from.setHours(0, 0, 0, 0)
  } else if (range === '7d') {
    from.setDate(now.getDate() - 7)
  } else if (range === '30d') {
    from.setDate(now.getDate() - 30)
  } else {
    return null
  }
  return from.toISOString()
}

exports.getAll = async (req, res, next) => {
  try {
    const {
      status = 'ALL',
      severity = 'ALL',
      eventType = 'ALL',
      vehicleId = '',
      range = 'all',
      search = '',
      limit = '25',
      page = '1',
    } = req.query

    let query = supabase
      .from('notifications')
      .select('*')
      .neq('type', 'system')
      .order('created_at', { ascending: false })
      .limit(300)

    if (severity && severity !== 'ALL') {
      query = query.eq('severity', severity)
    }
    if (eventType && eventType !== 'ALL') {
      query = query.eq('type', eventType)
    }
    if (vehicleId) {
      query = query.eq('vehicle_id', vehicleId)
    }
    const rangeStart = getRangeStartISO(range)
    if (rangeStart) {
      query = query.gte('created_at', rangeStart)
    }

    const { data, error } = await query
    if (error) throw error

    const mapped = (data || []).map(fromDbAlert)

    const statusCounts = { New: 0, Acknowledged: 0, Resolved: 0 }
    for (const a of mapped) {
      if (statusCounts[a.status] !== undefined) statusCounts[a.status]++
    }

    const q = String(search || '').trim().toLowerCase()
    const filtered = mapped.filter((a) => {
      if (status && status !== 'ALL' && a.status !== status) return false
      if (q) {
        const hay = `${a.vehicleName || ''} ${a.vehicleCode || ''} ${a.geofenceName || ''} ${a.title || ''} ${a.description || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const lim = Math.min(Math.max(1, parseInt(limit, 10) || 25), 100)
    const pg = Math.max(1, parseInt(page, 10) || 1)
    const start = (pg - 1) * lim
    const paginated = filtered.slice(start, start + lim)

    res.json({
      success: true,
      data: paginated,
      total: filtered.length,
      page: pg,
      limit: lim,
      unresolvedCount: statusCounts.New + statusCounts.Acknowledged,
      statusCounts,
    })
  } catch (err) {
    next(err)
  }
}

async function updateAlertStatus(id, nextStatus) {
  const { data: existing, error: fetchErr } = await supabase
    .from('notifications')
    .select('*')
    .eq('id', id)
    .neq('type', 'system')
    .single()

  if (fetchErr || !existing) return null

  const nowIso = new Date().toISOString()
  const nextMetadata = {
    ...(existing.metadata || {}),
    status: nextStatus,
  }
  if (nextStatus === 'Acknowledged') {
    nextMetadata.acknowledgedAt = nowIso
  } else if (nextStatus === 'Resolved') {
    if (!nextMetadata.acknowledgedAt) nextMetadata.acknowledgedAt = nowIso
    nextMetadata.resolvedAt = nowIso
  }

  const { data: updated, error: updErr } = await supabase
    .from('notifications')
    .update({
      read: true,
      metadata: nextMetadata,
    })
    .eq('id', id)
    .select()
    .single()

  if (updErr) throw updErr

  const formatted = fromDbAlert(updated)
  sseService.broadcast('alert:updated', formatted)
  return formatted
}

exports.acknowledge = async (req, res, next) => {
  try {
    const updated = await updateAlertStatus(req.params.id, 'Acknowledged')
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Alert not found' })
    }
    res.json({ success: true, data: updated })
  } catch (err) {
    next(err)
  }
}

exports.resolve = async (req, res, next) => {
  try {
    const updated = await updateAlertStatus(req.params.id, 'Resolved')
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Alert not found' })
    }
    res.json({ success: true, data: updated })
  } catch (err) {
    next(err)
  }
}

exports.acknowledgeAll = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .neq('type', 'system')
      .order('created_at', { ascending: false })
      .limit(250)

    if (error) throw error

    const nowIso = new Date().toISOString()
    let updatedCount = 0

    for (const row of data || []) {
      const currentStatus = row.metadata?.status || (row.read ? 'Acknowledged' : 'New')
      if (currentStatus === 'New') {
        const nextMeta = {
          ...(row.metadata || {}),
          status: 'Acknowledged',
          acknowledgedAt: nowIso,
        }
        const { error: uErr } = await supabase
          .from('notifications')
          .update({ read: true, metadata: nextMeta })
          .eq('id', row.id)
        if (!uErr) updatedCount++
      }
    }

    sseService.broadcast('alert:updated', { bulk: true, status: 'Acknowledged' })
    res.json({ success: true, updatedCount })
  } catch (err) {
    next(err)
  }
}
