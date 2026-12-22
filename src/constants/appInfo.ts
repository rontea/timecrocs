export type OpenSourceLibraryCategory = 'Frontend' | 'Backend & Data' | 'Cloud & AI' | 'Tooling & Web APIs';

export interface OpenSourceLibrary {
  name: string;
  version: string;
  license: string;
  category: OpenSourceLibraryCategory;
  description: string;
  url?: string;
}

export const APP_INFO = {
  name: 'timecrocs',
  version: '1.0.0-beta',
  releaseChannel: 'Beta',
  runtimeStack: 'React 19 · Vite 8 · Express · SQLite · Firebase',
  author: 'rontea',
  githubUrl: 'https://github.com/rontea/timecrocs',
  websiteUrl: 'https://rontea.github.io/rontea-2026/',
  sponsorsUrl: 'https://github.com/sponsors/rontea'
} as const;

export const OPEN_SOURCE_LIBRARIES: OpenSourceLibrary[] = [
  {
    name: 'React & React DOM',
    version: '19.0.1',
    license: 'MIT',
    category: 'Frontend',
    description: 'Declarative component UI framework powering the workspace views and modals.',
    url: 'https://react.dev/'
  },
  {
    name: 'Tailwind CSS',
    version: '4.3.3',
    license: 'MIT',
    category: 'Frontend',
    description: 'Utility-first CSS framework via @tailwindcss/vite for layout, spacing, and dark surfaces.',
    url: 'https://tailwindcss.com/'
  },
  {
    name: 'Lucide React',
    version: '0.546.0',
    license: 'ISC',
    category: 'Frontend',
    description: 'Crisp open-source SVG icon set used across navigation, calendar, and task controls.',
    url: 'https://lucide.dev/'
  },
  {
    name: 'Motion',
    version: '12.23.24',
    license: 'MIT',
    category: 'Frontend',
    description: 'Smooth UI transitions and micro-interaction primitives.',
    url: 'https://motion.dev/'
  },
  {
    name: 'date-fns & date-fns-tz',
    version: '4.4.0 / 3.2.0',
    license: 'MIT',
    category: 'Frontend',
    description: 'Immutable date math, calendar grids, and IANA multi-timezone formatting.',
    url: 'https://date-fns.org/'
  },
  {
    name: 'clsx & tailwind-merge',
    version: '2.1.1 / 3.7.0',
    license: 'MIT',
    category: 'Frontend',
    description: 'Conditional class composition and Tailwind utility conflict resolution.'
  },
  {
    name: 'Express',
    version: '4.21.2',
    license: 'MIT',
    category: 'Backend & Data',
    description: 'Node.js HTTP server handling /api/* endpoints, Outlook OAuth callbacks, and production static serving.',
    url: 'https://expressjs.com/'
  },
  {
    name: 'better-sqlite3',
    version: '13.0.3',
    license: 'MIT',
    category: 'Backend & Data',
    description: 'Synchronous SQLite3 engine in WAL mode for local persistence and admin allowlist state.',
    url: 'https://github.com/WiseLibs/better-sqlite3'
  },
  {
    name: 'tsx',
    version: '4.21.0',
    license: 'MIT',
    category: 'Backend & Data',
    description: 'Zero-config TypeScript execution runtime for the Express server.',
    url: 'https://tsx.is/'
  },
  {
    name: 'dotenv',
    version: '17.2.3',
    license: 'BSD-2-Clause',
    category: 'Backend & Data',
    description: 'Environment variable loading from .env files for server secrets and ports.'
  },
  {
    name: 'Firebase JS SDK',
    version: '13.4.0',
    license: 'Apache-2.0',
    category: 'Cloud & AI',
    description: 'Google Sign-In authentication and real-time Cloud Firestore synchronization.',
    url: 'https://firebase.google.com/'
  },
  {
    name: 'Google Gen AI SDK (@google/genai)',
    version: '3.9.0',
    license: 'Apache-2.0',
    category: 'Cloud & AI',
    description: 'Server-side Gemini model execution powering the Prompt Studio test runner.',
    url: 'https://ai.google.dev/'
  },
  {
    name: 'Vite & @vitejs/plugin-react',
    version: '8.3.0 / 6.1.1',
    license: 'MIT',
    category: 'Tooling & Web APIs',
    description: 'Frontend bundler, dev middleware, and production asset optimizer.',
    url: 'https://vite.dev/'
  },
  {
    name: 'TypeScript',
    version: '7.0.2',
    license: 'Apache-2.0',
    category: 'Tooling & Web APIs',
    description: 'End-to-end static type safety across client components and server routes.',
    url: 'https://www.typescriptlang.org/'
  },
  {
    name: 'esbuild & Autoprefixer',
    version: '0.28.0 / 10.4.21',
    license: 'MIT',
    category: 'Tooling & Web APIs',
    description: 'High-speed JavaScript bundling and vendor CSS prefixing.'
  },
  {
    name: 'ESLint & Firebase Security Rules Plugin',
    version: '10.15.0 / 0.0.2',
    license: 'MIT / Apache-2.0',
    category: 'Tooling & Web APIs',
    description: 'Static code quality checks and automated Firestore security rule auditing.'
  },
  {
    name: 'Web Audio API & Web Crypto API',
    version: 'Browser Standard',
    license: 'W3C',
    category: 'Tooling & Web APIs',
    description: 'Procedural Web Audio alert chimes and browser-based P2P sync payload encoding.'
  },
  {
    name: 'Plus Jakarta Sans & JetBrains Mono',
    version: 'Google Fonts',
    license: 'SIL OFL 1.1',
    category: 'Tooling & Web APIs',
    description: 'Primary geometric sans interface typeface paired with tabular monospace figures.'
  }
];
