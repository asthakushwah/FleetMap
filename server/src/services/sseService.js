/**
 * sseService.js — Server-Sent Events (SSE) broadcaster.
 *
 * Manages persistent client streams on GET /api/events/stream, sends
 * periodic heartbeat comments, assigns monotonic event IDs, and cleans
 * up disconnected sockets.
 */

class SSEService {
  constructor() {
    this.clients = new Set()
    this.eventId = 1
    this.heartbeatTimer = null
    this.startHeartbeat()
  }

  handleConnection(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': req.headers.origin || '*',
      'Access-Control-Allow-Credentials': 'true',
    })
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders()
    }

    const client = {
      id: `sse_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      res,
      connectedAt: new Date(),
    }

    this.clients.add(client)

    this.sendToClient(client, 'connected', {
      clientId: client.id,
      simulationMode: process.env.SIMULATION_ENABLED !== 'false',
      timestamp: new Date().toISOString(),
    })

    const cleanup = () => {
      this.clients.delete(client)
    }

    req.on('close', cleanup)
    req.on('error', cleanup)
  }

  sendToClient(client, eventType, data) {
    try {
      const id = this.eventId++
      const payload = `id: ${id}\nevent: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`
      client.res.write(payload)
    } catch {
      this.clients.delete(client)
    }
  }

  broadcast(eventType, data) {
    if (this.clients.size === 0) return

    const id = this.eventId++
    const payload = `id: ${id}\nevent: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`

    for (const client of Array.from(this.clients)) {
      try {
        client.res.write(payload)
      } catch {
        this.clients.delete(client)
      }
    }
  }

  startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer)
    this.heartbeatTimer = setInterval(() => {
      if (this.clients.size === 0) return
      const ping = `: heartbeat ${Date.now()}\n\n`
      for (const client of Array.from(this.clients)) {
        try {
          client.res.write(ping)
        } catch {
          this.clients.delete(client)
        }
      }
    }, 15000)
    if (typeof this.heartbeatTimer.unref === 'function') {
      this.heartbeatTimer.unref()
    }
  }

  getClientCount() {
    return this.clients.size
  }
}

module.exports = new SSEService()
