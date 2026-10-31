/**
 * App.jsx — Root application component.
 *
 * Wraps everything in:
 *   1. SocketProvider — one shared WebSocket connection
 *   2. ToastProvider — global notifications
 *   3. VehicleProvider — shared live vehicle state
 *   4. BrowserRouter — React Router
 *
 * The AppLayout component renders the sidebar + top bar and provides
 * a content area where each page mounts.
 */
import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { SocketProvider } from './context/SocketContext'
import { ToastProvider } from './context/ToastContext'
import { VehicleProvider } from './context/VehicleContext'
import AppLayout from './layouts/AppLayout'
import Dashboard from './pages/Dashboard'
import Vehicles from './pages/Vehicles'
import VehicleDetail from './pages/VehicleDetail'
import LiveMap from './pages/LiveMap'
import Geofences from './pages/Geofences'
import Alerts from './pages/Alerts'
import Settings from './pages/Settings'

export default function App() {
  return (
    <SocketProvider>
      <ToastProvider>
        <VehicleProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<AppLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="vehicles" element={<Vehicles />} />
                <Route path="vehicles/:id" element={<VehicleDetail />} />
                <Route path="map" element={<LiveMap />} />
                <Route path="geofences" element={<Geofences />} />
                <Route path="alerts" element={<Alerts />} />
                <Route path="settings" element={<Settings />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </VehicleProvider>
      </ToastProvider>
    </SocketProvider>
  )
}
