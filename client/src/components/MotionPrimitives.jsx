/**
 * MotionPrimitives.jsx — Subtle, fast (150–250ms) UI animation helpers & skeletons.
 */
import React, { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

/**
 * Smoothly interpolates numeric KPI values over ~240ms when data changes.
 */
export function AnimatedNumber({ value, suffix = '' }) {
  const target = typeof value === 'number' && Number.isFinite(value) ? value : 0
  const shouldReduce = useReducedMotion()
  const [display, setDisplay] = useState(target)
  const prevRef = useRef(target)

  useEffect(() => {
    if (shouldReduce) {
      setDisplay(target)
      prevRef.current = target
      return undefined
    }
    const startVal = prevRef.current
    if (startVal === target) return undefined

    const duration = 240
    const startTime = performance.now()
    let rafId = null

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = Math.round(startVal + (target - startVal) * eased)
      setDisplay(next)
      if (progress < 1) {
        rafId = requestAnimationFrame(step)
      } else {
        prevRef.current = target
      }
    }

    rafId = requestAnimationFrame(step)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      prevRef.current = target
    }
  }, [target, shouldReduce])

  return (
    <span className="tabular-nums">
      {display}
      {suffix}
    </span>
  )
}

export function PageTransition({ children, className = '' }) {
  const shouldReduce = useReducedMotion()
  return (
    <motion.div
      initial={shouldReduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerGrid({ children, className = '' }) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.035 } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerCard({ children, className = '' }) {
  const shouldReduce = useReducedMotion()
  return (
    <motion.div
      variants={
        shouldReduce
          ? undefined
          : {
              hidden: { opacity: 0, y: 8 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
            }
      }
      className={`transition-colors duration-150 ${className}`}
    >
      {children}
    </motion.div>
  )
}

export function SkeletonCard({ className = '' }) {
  return (
    <div className={`card animate-pulse space-y-3 ${className}`}>
      <div className="flex items-center justify-between">
        <div className="h-3 w-24 rounded bg-inset" />
        <div className="h-4 w-4 rounded bg-inset" />
      </div>
      <div className="h-7 w-16 rounded bg-inset" />
      <div className="pt-2 border-t border-edge flex justify-between">
        <div className="h-2.5 w-20 rounded bg-inset" />
        <div className="h-2.5 w-12 rounded bg-inset" />
      </div>
    </div>
  )
}

export function SkeletonTable({ rows = 6 }) {
  return (
    <div className="card p-0 overflow-hidden animate-pulse">
      <div className="h-10 bg-table-head border-b border-edge" />
      <div className="divide-y divide-edge">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="h-3.5 w-32 rounded bg-inset" />
            <div className="h-3.5 w-24 rounded bg-inset" />
            <div className="h-5 w-16 rounded-full bg-inset" />
            <div className="h-3.5 w-20 rounded bg-inset hidden sm:block" />
          </div>
        ))}
      </div>
    </div>
  )
}
