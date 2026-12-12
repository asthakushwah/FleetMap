/**
 * PortalModal.jsx — React Portal modal/drawer with proper z-index hierarchy,
 * body scroll locking, Escape key support, and reduced-motion animations.
 */
import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'

export default function PortalModal({
  children,
  onClose,
  disableClose = false,
  variant = 'dialog', // 'dialog' | 'drawer'
  maxWidthClass = 'max-w-[700px]',
  ariaLabelledBy,
}) {
  const shouldReduce = useReducedMotion()

  // Lock background page scroll while modal is open (safe for nested modals)
  useEffect(() => {
    const count = Number(document.body.dataset.fmModalCount || '0') + 1
    document.body.dataset.fmModalCount = String(count)
    if (count === 1) {
      document.body.dataset.fmPrevOverflow = document.body.style.overflow || ''
      document.body.style.overflow = 'hidden'
    }
    return () => {
      const nextCount = Math.max(0, Number(document.body.dataset.fmModalCount || '1') - 1)
      document.body.dataset.fmModalCount = String(nextCount)
      if (nextCount === 0) {
        document.body.style.overflow = document.body.dataset.fmPrevOverflow || ''
        delete document.body.dataset.fmPrevOverflow
        delete document.body.dataset.fmModalCount
      }
    }
  }, [])

  // Close on Escape unless save/delete is actively in progress
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !disableClose) {
        e.stopPropagation()
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, disableClose])

  if (typeof document === 'undefined') return null

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget && !disableClose) {
      onClose?.()
    }
  }

  const isDrawer = variant === 'drawer'

  return createPortal(
    <motion.div
      initial={shouldReduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={shouldReduce ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      onClick={handleBackdropClick}
      role="presentation"
      className={
        isDrawer
          ? 'fm-modal-backdrop flex justify-end bg-slate-950/70 backdrop-blur-[2px]'
          : 'fm-modal-backdrop flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-[2px]'
      }
    >
      {isDrawer ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          initial={shouldReduce ? false : { x: '100%' }}
          animate={{ x: 0 }}
          exit={shouldReduce ? { opacity: 0 } : { x: '100%' }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onClick={(e) => e.stopPropagation()}
          className="fm-modal-dialog w-full max-w-md bg-card border-l border-edge-strong h-full flex flex-col shadow-popover overflow-hidden"
        >
          {children}
        </motion.div>
      ) : (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          initial={shouldReduce ? false : { opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={shouldReduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
          transition={{ duration: 0.19, ease: 'easeOut' }}
          onClick={(e) => e.stopPropagation()}
          className={`fm-modal-dialog w-[calc(100vw-1rem)] sm:w-full ${maxWidthClass} max-h-[94dvh] sm:max-h-[90vh] bg-card border border-edge-strong rounded-xl shadow-popover flex flex-col overflow-hidden`}
        >
          {children}
        </motion.div>
      )}
    </motion.div>,
    document.body
  )
}
