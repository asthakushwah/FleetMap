/**
 * SocketContext.jsx
 *
 * Provides the socket instance and connection status to the entire app.
 * Components call useSocket() to access the socket and listen to events.
 *
 * Why a context? If every component created its own socket connection,
 * we'd have N connections to the server. A context ensures exactly one
 * connection is shared across all consumers.
 */
import React, { createContext, useContext, useEffect, useState } from 'react'
import socket from '../services/socket'

const SocketContext = createContext(null)

export function SocketProvider({ children }) {
  const [isConnected, setIsConnected] = useState(false)
  const [connectionError, setConnectionError] = useState(null)

  useEffect(() => {
    // Connect when the provider mounts (i.e., when the app starts)
    socket.connect()

    function onConnect() {
      setIsConnected(true)
      setConnectionError(null)
    }

    function onDisconnect(reason) {
      setIsConnected(false)
      console.warn('[Socket] Disconnected:', reason)
    }

    function onConnectError(err) {
      setConnectionError(err.message)
      console.error('[Socket] Connection error:', err.message)
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)

    // Cleanup: remove listeners but keep the connection alive
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
    }
  }, [])

  return (
    <SocketContext.Provider value={{ socket, isConnected, connectionError }}>
      {children}
    </SocketContext.Provider>
  )
}

export function useSocket() {
  const ctx = useContext(SocketContext)
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider')
  return ctx
}
