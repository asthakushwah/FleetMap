/**
 * App.jsx — Root FleetMap application with Auth, Sign Up, Google OAuth, RBAC & SSE.
 */
import React from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AuthProvider, useAuth } from './context/AuthContext'
import { EventStreamProvider } from './context/EventStreamContext'
import { ToastProvider } from './context/ToastContext'
import { VehicleProvider } from './context/VehicleContext'
import { NotificationProvider } from './context/NotificationContext'
import AppLayout from './layouts/AppLayout'
import Login from './pages/Login'
import SignUp from './pages/SignUp'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import AuthCallback from './pages/AuthCallback'
import Dashboard from './pages/Dashboard'
import Vehicles from './pages/Vehicles'
import VehicleDetail from './pages/VehicleDetail'
import LiveMap from './pages/LiveMap'
import RouteHistory from './pages/RouteHistory'
import Geofences from './pages/Geofences'
import Alerts from './pages/Alerts'

function ProtectedRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth()
  const location = useLocation()

  if (initializing) {
    return (
      <div className="h-screen bg-canvas flex items-center justify-center text-xs text-ink-secondary">
        Verifying session...
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth()
  if (initializing) return null
  if (isAuthenticated) return <Navigate to="/dashboard" replace />
  return children
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <EventStreamProvider>
          <ToastProvider>
            <VehicleProvider>
              <NotificationProvider>
                <BrowserRouter>
                  <Routes>
                    <Route
                      path="/login"
                      element={
                        <PublicOnlyRoute>
                          <Login />
                        </PublicOnlyRoute>
                      }
                    />
                    <Route
                      path="/signup"
                      element={
                        <PublicOnlyRoute>
                          <SignUp />
                        </PublicOnlyRoute>
                      }
                    />
                    <Route path="/register" element={<Navigate to="/signup" replace />} />
                    <Route
                      path="/forgot-password"
                      element={
                        <PublicOnlyRoute>
                          <ForgotPassword />
                        </PublicOnlyRoute>
                      }
                    />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/auth/callback" element={<AuthCallback />} />

                    <Route
                      path="/"
                      element={
                        <ProtectedRoute>
                          <AppLayout />
                        </ProtectedRoute>
                      }
                    >
                      <Route index element={<Navigate to="/dashboard" replace />} />
                      <Route path="overview" element={<Navigate to="/dashboard" replace />} />
                      <Route path="dashboard" element={<Dashboard />} />
                      <Route path="map" element={<LiveMap />} />
                      <Route path="history" element={<RouteHistory />} />
                      <Route path="vehicles" element={<Vehicles />} />
                      <Route path="vehicles/:id" element={<VehicleDetail />} />
                      <Route path="geofences" element={<Geofences />} />
                      <Route path="alerts" element={<Alerts />} />
                      <Route path="*" element={<Navigate to="/dashboard" replace />} />
                    </Route>
                  </Routes>
                </BrowserRouter>
              </NotificationProvider>
            </VehicleProvider>
          </ToastProvider>
        </EventStreamProvider>
      </AuthProvider>
    </MotionConfig>
  )
}
