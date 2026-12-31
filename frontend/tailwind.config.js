import tailwindColors from 'tailwindcss/colors.js';
import plugin from 'tailwindcss/plugin.js';
import { darkTheme, lightTheme, rgbChannels, scales } from './src/theme/palette.js';

// Variáveis de CSS de cada tema: --color-surface e, para as cores com transparência, --surface-rgb.
const themeVariables = theme => Object.fromEntries(Object.entries(theme).flatMap(([name, hex]) => [[`--color-${name}`, hex], [`--${name}-rgb`, rgbChannels(hex)]]));
const themed = name => `rgb(var(--${name}-rgb) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontSize: {
        // No modo compacto a base encolhe, mas a letra pequena para em 11px.
        xs: ['max(11px, 0.75rem)', { lineHeight: '1rem' }],
      },
      fontFamily: {
        sans: ['"Archivo Variable"', 'Archivo', 'system-ui', 'sans-serif'],
      },
      // Cantos discretos: a forma marcante é a inclinação do logo, não o arredondamento.
      borderRadius: {
        DEFAULT: '3px', md: '4px', lg: '5px', xl: '6px', '2xl': '8px', '3xl': '12px',
      },
      colors: {
        primary: { DEFAULT: themed('primary'), hover: themed('primary-hover') },
        secondary: scales.marca[800],
        accent: scales.marca[200],
        surface: '#FFFFFF',
        background: themed('background'),
        ...scales,
        // As telas usam os nomes do Tailwind; aqui eles apontam para a paleta do sistema:
        // os verdes (positivo, concluído) são o azul da marca, e os azuis (informação), o grafite frio.
        gray: scales.grafite, slate: scales.grafite, zinc: scales.grafite, neutral: scales.grafite, stone: scales.grafite,
        green: scales.marca, emerald: scales.marca, teal: scales.marca,
        amber: scales.tijolo, orange: scales.tijolo, yellow: scales.tijolo,
        blue: scales.aco, sky: scales.aco, cyan: scales.aco, indigo: scales.aco, violet: scales.aco, purple: scales.aco,
        red: scales.rubi, rose: scales.rubi,
        // Na agenda a cor identifica o tipo do compromisso, por isso cada tipo tem a sua.
        evento: { azul: tailwindColors.sky, verde: tailwindColors.emerald, ambar: tailwindColors.amber, roxo: tailwindColors.violet },
      },
      animation: {
        // Animações customizadas
        'fade-in': 'fadeIn 0.3s ease-in-out',
        'fade-out': 'fadeOut 0.3s ease-in-out',
        'slide-in-up': 'slideInUp 0.4s ease-out',
        'slide-in-down': 'slideInDown 0.4s ease-out',
        'slide-in-left': 'slideInLeft 0.4s ease-out',
        'slide-in-right': 'slideInRight 0.4s ease-out',
        'scale-in': 'scaleIn 0.3s ease-out',
        'pulse-soft': 'pulseSoft 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'bounce-gentle': 'bounceGentle 1s ease-in-out infinite',
        'shimmer': 'shimmer 2s infinite',
        'glow': 'glow 2s ease-in-out infinite',
        'wiggle': 'wiggle 0.6s ease-in-out',
        'rotate-in': 'rotateIn 0.4s ease-out',
        'flip-in': 'flipIn 0.5s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        fadeOut: {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        slideInUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInDown: {
          '0%': { opacity: '0', transform: 'translateY(-20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInLeft: {
          '0%': { opacity: '0', transform: 'translateX(-30px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(30px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.7' },
        },
        bounceGentle: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-1000px 0' },
          '100%': { backgroundPosition: '1000px 0' },
        },
        glow: {
          '0%, 100%': { boxShadow: '0 0 5px rgb(var(--primary-rgb) / 0.45)' },
          '50%': { boxShadow: '0 0 20px rgb(var(--primary-rgb) / 0.75)' },
        },
        wiggle: {
          '0%, 100%': { transform: 'rotate(0deg)' },
          '25%': { transform: 'rotate(-1deg)' },
          '75%': { transform: 'rotate(1deg)' },
        },
        rotateIn: {
          '0%': { opacity: '0', transform: 'rotate(-10deg)' },
          '100%': { opacity: '1', transform: 'rotate(0deg)' },
        },
        flipIn: {
          '0%': { opacity: '0', transform: 'perspective(400px) rotateY(90deg)' },
          '100%': { opacity: '1', transform: 'perspective(400px) rotateY(0deg)' },
        },
      },
      transitionDuration: {
        '250': '250ms',
        '350': '350ms',
      },
    },
  },
  plugins: [
    plugin(({ addBase, addUtilities }) => {
      addBase({ ':root': themeVariables(lightTheme), ':root[data-theme="dark"]': themeVariables(darkTheme) });
      // Archivo larga: títulos e números de destaque.
      addUtilities({ '.font-wide': { 'font-stretch': '116%' }, '.font-display': { 'font-stretch': '125%', 'letter-spacing': '-0.015em' } });
    }),
    // compact: só no computador e com a interface compacta (utils/interfaceSize.js).
    plugin(({ addVariant }) => addVariant('compact', '@media (min-width: 1024px) { html[data-density="compact"] & }')),
  ],
}
