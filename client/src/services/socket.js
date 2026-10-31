/**
 * socket.js — Singleton Socket.IO client.
 *
 * We create ONE socket connection for the entire application and export
 * it. Components consume it via SocketContext rather than calling
 * io() themselves. This prevents duplicate connections and makes
 * cleanup straightforward.
 */
import { io } from 'socket.io-client'

const SOCKET_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace('/api', '')
  : 'http://localhost:3001'

const socket = io(SOCKET_URL, {
  autoConnect: false,          // We connect manually after the app mounts
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  transports: ['websocket', 'polling'],
})

export default socket
