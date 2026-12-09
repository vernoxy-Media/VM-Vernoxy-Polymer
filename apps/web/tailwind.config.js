/** @type {import('tailwindcss').Config} */

// ---------------------------------------------------------------------------
// Jay Polymers ERP design tokens
//
// One brand colour (vivid blue, brand-700) plus four semantic colours:
//   success = emerald, warning = amber, error = rose, neutral = slate.
// Decorative accent hues used here and there (indigo, purple, sky, cyan, teal)
// are folded into the brand ramp so the whole app reads as one palette.
// ---------------------------------------------------------------------------
const brand = {
  50: '#eff5ff',
  100: '#dce8fe',
  200: '#c0d6fe',
  300: '#94b9fd',
  400: '#6195fa',
  500: '#3b76f6',
  600: '#2f6bf0',
  700: '#2563eb', // primary actions (vivid ERP blue, matches the logo swoosh)
  800: '#1d4ed8', // primary hover
  900: '#1e3a8a',
  950: '#172554',
};

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand,
        canvas: '#f5f7fb', // app background
        navy: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#090d16',
        },
        // Accent hues folded into the brand ramp (one calm palette)
        teal: brand,
        indigo: brand,
        purple: brand,
        sky: brand,
        blue: brand,
      },
      borderRadius: {
        // --radius is 0.875rem (14px) and is defined in index.css.
        // lg = small token (10px) for controls, xl = default (14px) for cards.
        md: '8px',
        lg: 'calc(var(--radius) - 4px)',
        xl: 'var(--radius)',
        '2xl': '20px', // cards and tables
        '3xl': '24px', // floating sidebar
      },
      maxWidth: {
        page: '90rem', // wide page content (1,440px)
        form: '60rem', // form pages (960px)
      },
      width: {
        sidebar: '16.5rem', // expanded sidebar (264px)
        'sidebar-rail': '5rem', // collapsed icon-only sidebar (80px)
      },
      fontWeight: {
        // Three weights only: 400 body, 500 labels / secondary text, 600 emphasis and headings.
        // bold / extrabold / black all resolve to 600 so the UI never looks heavy or uneven.
        bold: '600',
        extrabold: '600',
        black: '600',
      },
      letterSpacing: {
        wider: '0.04em',
        widest: '0.06em',
      },
      boxShadow: {
        '2xs': '0 1px 1px 0 rgb(15 23 42 / 0.03)',
        xs: '0 1px 2px 0 rgb(16 24 40 / 0.04), 0 1px 3px 0 rgb(16 24 40 / 0.03)',
        sm: '0 1px 2px 0 rgb(15 23 42 / 0.06)',
        md: '0 4px 8px -2px rgb(15 23 42 / 0.08), 0 2px 4px -2px rgb(15 23 42 / 0.04)',
        lg: '0 12px 24px -6px rgb(15 23 42 / 0.12)',
        'brand': '0 1px 2px 0 rgb(30 91 153 / 0.20)',
        'brand-lg': '0 4px 12px -2px rgb(30 91 153 / 0.20)',
        // soft lifted card used by tables, filter bars and panels
        card: '0 1px 2px 0 rgb(15 23 42 / 0.04), 0 10px 28px -14px rgb(15 23 42 / 0.12)',
      },
      fontSize: {
        // One type scale for the whole app (px, independent of the root size).
        // Body text is 14px (set in index.css); UI labels mostly use xs/sm.
        xs: ['12px', { lineHeight: '16px' }],
        sm: ['14px', { lineHeight: '20px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['18px', { lineHeight: '28px' }],
        xl: ['20px', { lineHeight: '28px' }],
        '2xl': ['24px', { lineHeight: '32px' }],
        '3xl': ['30px', { lineHeight: '36px' }],
        '4xl': ['36px', { lineHeight: '40px' }],
      },
      fontFamily: {
        sans: ['Geist', 'Inter', '"SF Pro Display"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      }
    },
  },
  plugins: [],
}
