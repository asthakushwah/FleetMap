/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--fm-bg-canvas)',
        sidebar: 'var(--fm-bg-sidebar)',
        topbar: 'var(--fm-bg-topbar)',
        inset: 'var(--fm-bg-inset)',
        'table-head': 'var(--fm-bg-table-head)',
        card: {
          DEFAULT: 'var(--fm-bg-card)',
          hover: 'var(--fm-bg-card-hover)',
        },
        edge: {
          DEFAULT: 'var(--fm-border-edge)',
          strong: 'var(--fm-border-strong)',
        },
        ink: {
          primary: 'var(--fm-text-primary)',
          secondary: 'var(--fm-text-secondary)',
          muted: 'var(--fm-text-muted)',
        },
        brand: {
          DEFAULT: 'var(--fm-brand)',
          hover: 'var(--fm-brand-hover)',
          soft: 'var(--fm-brand-soft)',
          border: 'var(--fm-brand-border)',
          ink: 'var(--fm-brand-ink)',
        },
        status: {
          active: 'var(--fm-status-active)',
          'active-text': 'var(--fm-status-active-text)',
          warning: 'var(--fm-status-warning)',
          'warning-text': 'var(--fm-status-warning-text)',
          critical: 'var(--fm-status-critical)',
          'critical-text': 'var(--fm-status-critical-text)',
          offline: 'var(--fm-status-offline)',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'monospace'],
      },
      boxShadow: {
        'panel': '0 1px 2px 0 rgba(0, 0, 0, 0.35)',
        'popover': '0 10px 28px -4px rgba(2, 6, 14, 0.72)',
      },
    },
  },
  plugins: [],
}
