/**
 * GeofenceEventListener.jsx
 *
 * Invisible component that subscribes to Socket.IO geofence events
 * and shows toast notifications. Lives in AppLayout so it persists
 * across page navigations.
 */
import { useEffect } from 'react'
import { useSocket } from '../context/SocketContext'
import { useToast } from '../context/ToastContext'

export default function GeofenceEventListener() {
  const { socket } = useSocket()
  const { addToast } = useToast()

  useEffect(() => {
    function onEnter(event) {
      addToast({
        type: 'enter',
        title: `🟢 Geofence Entry`,
        message: `${event.vehicleName} entered ${event.geofenceName}`,
        duration: 6000,
      })
    }

    function onExit(event) {
      addToast({
        type: 'exit',
        title: `🔴 Geofence Exit`,
        message: `${event.vehicleName} left ${event.geofenceName}`,
        duration: 6000,
      })
    }

    function onDeviation(event) {
      addToast({
        type: 'warn',
        title: `⚠️ Route Deviation`,
        message: `${event.vehicleName} deviated ${Math.round(event.distanceFromRoute)}m from route`,
        duration: 8000,
      })
    }

    socket.on('geofence:enter', onEnter)
    socket.on('geofence:exit', onExit)
    socket.on('route:deviation', onDeviation)

    return () => {
      socket.off('geofence:enter', onEnter)
      socket.off('geofence:exit', onExit)
      socket.off('route:deviation', onDeviation)
    }
  }, [socket, addToast])

  return null
}
