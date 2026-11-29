import type { Theme } from '../hooks/useTheme'
import AmbientBackground from './AmbientBackground'
import Landing3DShowcase, { Landing3DCube } from './Landing3DShowcase'
import ThemeToggle from './ThemeToggle'

type Props = {
  onOpenAuth: (mode: 'login' | 'signup') => void
  theme?: Theme
  onToggleTheme?: () => void
}

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: '📤',
    title: 'Post Surplus Food',
    description:
      'Share food name, quantity, pickup window, dietary tags, and an optional photo with automatic EXIF stripping and AI autofill.',
    accent:
      'border-emerald-200/80 dark:border-emerald-500/25',
  },
  {
    step: '02',
    icon: '🗺️',
    title: 'Discover Nearby',
    description:
      'Rescuers browse real-time listings or the interactive area map ranked by pickup urgency, distance, and food category.',
    accent:
      'border-teal-200/80 dark:border-teal-500/25',
  },
  {
    step: '03',
    icon: '🤝',
    title: 'Claim & Coordinate',
    description:
      'Atomic server-side claiming reserves the food and unlocks the private pickup address, donor phone, and in-app chat.',
    accent:
      'border-amber-200/80 dark:border-amber-500/25',
  },
  {
    step: '04',
    icon: '🔑',
    title: 'PIN Handoff & Impact',
    description:
      'Confirm the pickup with a 4-digit handoff PIN and log estimated meals rescued, food weight, and CO₂e avoided.',
    accent:
      'border-sky-200/80 dark:border-sky-500/25',
  },
] as const

const PLATFORM_PILLARS = [
  {
    icon: '🛡️',
    title: 'Privacy-First Architecture',
    description:
      'Public listings display only a broad neighborhood area. Exact street addresses and phone numbers stay locked behind Row Level Security until a listing is claimed.',
  },
  {
    icon: '🥗',
    title: 'Food Safety & Allergen Clarity',
    description:
      'Clear badges highlight dietary type, storage temperature (hot, refrigerated, room temp, frozen), and common allergens before anyone claims.',
  },
  {
    icon: '⚡',
    title: 'Real-Time Sync & Smart Ranking',
    description:
      'WebSocket updates keep availability accurate across tabs, while Rescue Score prioritizes perishable food nearing the end of its pickup window.',
  },
] as const

const DONOR_GROUPS = [
  'Restaurants & Kitchens',
  'Bakeries & Cafes',
  'Catering & Events',
  'Grocery Stores',
  'NGOs & Shelters',
  'Home Donors',
] as const

export default function LandingPage({
  onOpenAuth,
  theme = 'light',
  onToggleTheme,
}: Props) {
  return (
    <div className="fr-hero-backdrop relative min-h-screen text-slate-900 transition-colors dark:text-slate-100">
      <AmbientBackground />

      {/* Floating 3D Glass Navigation */}
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="fr-nav-rim mx-auto max-w-6xl rounded-2xl p-[1px]">
          <div className="fr-nav-island relative flex items-center justify-between gap-3 overflow-hidden rounded-[15px] px-3.5 py-2.5 transition-all sm:gap-4 sm:px-5 sm:py-3">
            {/* Subtle top prism sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent dark:via-emerald-300/60"
            />

            <a
              href="#top"
              className="group flex items-center gap-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <div className="rounded-xl bg-gradient-to-br from-emerald-400/80 via-teal-400/70 to-amber-300/80 p-[1.5px] shadow-sm transition-transform duration-200 group-hover:scale-105 dark:from-emerald-400/60 dark:via-teal-400/50 dark:to-amber-300/50">
                <div className="overflow-hidden rounded-[10px] bg-[#faf8f5] p-1 dark:bg-[#0d1b15]">
                  <img
                    src="/logo.jpg"
                    alt="Food Rescue logo"
                    className="h-9 w-auto rounded-md object-contain sm:h-10"
                    width={110}
                    height={40}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <p className="bg-gradient-to-r from-slate-900 via-emerald-800 to-green-700 bg-clip-text text-base font-extrabold tracking-tight text-transparent sm:text-lg dark:from-white dark:via-emerald-200 dark:to-teal-300">
                    Food Rescue
                  </p>
                  <span className="hidden items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-50/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 shadow-2xs sm:inline-flex dark:border-emerald-400/30 dark:bg-emerald-950/90 dark:text-emerald-300">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)]"
                      aria-hidden="true"
                    />
                    Live Board
                  </span>
                </div>
                <p className="hidden text-[11px] font-medium text-slate-600 sm:block dark:text-slate-300/80">
                  Share Food • Reduce Waste • Nourish Lives
                </p>
              </div>
            </a>

            <nav
              aria-label="Landing sections"
              className="hidden items-center gap-1 rounded-xl border border-emerald-200/70 bg-white/75 p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm md:flex dark:border-emerald-500/20 dark:bg-[#08130f]/75 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]"
            >
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800 hover:shadow-2xs dark:text-slate-200 dark:hover:bg-emerald-900/60 dark:hover:text-emerald-200"
              >
                <span aria-hidden="true" className="text-emerald-600 dark:text-emerald-400">
                  ✦
                </span>
                How It Works
              </a>
              <a
                href="#safety-privacy"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800 hover:shadow-2xs dark:text-slate-200 dark:hover:bg-emerald-900/60 dark:hover:text-emerald-200"
              >
                <span aria-hidden="true" className="text-teal-600 dark:text-teal-400">
                  🛡️
                </span>
                Safety &amp; Privacy
              </a>
              <a
                href="#get-started"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800 hover:shadow-2xs dark:text-slate-200 dark:hover:bg-emerald-900/60 dark:hover:text-emerald-200"
              >
                <span aria-hidden="true" className="text-amber-600 dark:text-amber-400">
                  ⚡
                </span>
                Get Started
              </a>
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5">
              {onToggleTheme && (
                <ThemeToggle
                  theme={theme}
                  onToggle={onToggleTheme}
                  size="sm"
                />
              )}

              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-xl border border-emerald-200/90 bg-white/95 px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-[inset_0_1px_0_rgba(255,255,255,1),inset_0_-1px_0_rgba(15,23,42,0.05),0_3px_10px_-3px_rgba(15,23,42,0.12)] transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50/70 hover:text-emerald-900 active:translate-y-0 sm:px-4 dark:border-emerald-400/25 dark:bg-emerald-950/80 dark:text-slate-100 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),inset_0_-1px_0_rgba(0,0,0,0.4),0_4px_14px_-4px_rgba(0,0,0,0.65)] dark:hover:border-emerald-400/50 dark:hover:bg-emerald-900/80 dark:hover:text-white"
              >
                Login
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="fr-btn-3d rounded-xl bg-gradient-to-r from-green-600 via-emerald-600 to-teal-600 px-4 py-2 text-sm font-semibold text-white hover:from-green-500 hover:via-emerald-500 hover:to-teal-500 sm:px-5 dark:from-emerald-500 dark:via-emerald-600 dark:to-teal-500 dark:hover:from-emerald-400 dark:hover:via-emerald-500 dark:hover:to-teal-400"
              >
                Sign Up →
              </button>
            </div>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 sm:pt-14">
        {/* Hero Section + 3D Workflow Preview */}
        <section className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/80 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs backdrop-blur-sm dark:border-emerald-500/30 dark:bg-emerald-950/70 dark:text-emerald-300">
              <span
                className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                aria-hidden="true"
              />
              Local Surplus Food Sharing Platform
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1] dark:text-slate-50">
              Rescue good food before it{' '}
              <span className="bg-gradient-to-r from-green-600 via-emerald-600 to-teal-600 bg-clip-text text-transparent dark:from-emerald-400 dark:via-teal-300 dark:to-amber-300">
                goes to waste.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg dark:text-slate-300">
              Food Rescue connects surplus food donors with nearby people and
              community organizations in real time. Post available meals in
              seconds, protect private pickup details until claimed, and verify
              every handoff cleanly.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="fr-btn-3d rounded-2xl bg-green-600 px-6 py-3.5 text-base font-semibold text-white hover:bg-green-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                Create Free Account
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="fr-surface-3d rounded-2xl border border-slate-300/90 px-6 py-3.5 text-base font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-green-500/50 dark:border-emerald-500/25 dark:text-slate-100 dark:hover:border-emerald-400/50"
              >
                Login to Continue →
              </button>
            </div>

            <div className="mt-8 flex flex-wrap gap-2">
              {DONOR_GROUPS.map((group) => (
                <span
                  key={group}
                  className="fr-3d-keycap rounded-full border border-slate-200/90 bg-white/85 px-3 py-1 text-xs font-medium text-slate-700 backdrop-blur-xs dark:border-emerald-500/25 dark:bg-emerald-950/65 dark:text-slate-200"
                >
                  {group}
                </span>
              ))}
            </div>
          </div>

          {/* Interactive 3D Perspective Stage */}
          <div className="lg:col-span-6">
            <Landing3DShowcase />
          </div>
        </section>

        {/* How Food Rescue Works */}
        <section
          id="how-it-works"
          className="mt-20 scroll-mt-24"
          aria-labelledby="how-it-works-heading"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-green-700 dark:text-emerald-400">
              How It Works
            </p>
            <h2
              id="how-it-works-heading"
              className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
            >
              From surplus kitchen to rescued meal in four steps
            </h2>
            <p className="mt-3 text-slate-600 dark:text-slate-300">
              Designed to make donating and claiming surplus food fast,
              privacy-safe, and reliable across every pickup window.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className={`fr-surface-3d fr-feature-3d fr-3d-slab rounded-2xl border p-6 ${item.accent}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="fr-3d-pedestal flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-white to-emerald-50 text-2xl dark:border-emerald-500/35 dark:from-emerald-900/70 dark:to-emerald-950/90"
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span className="fr-3d-keycap rounded-lg border border-slate-200/80 bg-white/90 px-2.5 py-1 text-[11px] font-bold tracking-widest text-slate-500 dark:border-emerald-500/25 dark:bg-emerald-950/80 dark:text-emerald-300">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-slate-900 dark:text-slate-50">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Key Platform Capabilities */}
        <section
          id="safety-privacy"
          className="mt-20 scroll-mt-24"
          aria-labelledby="platform-pillars-heading"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-green-700 dark:text-emerald-400">
              Built With Care
            </p>
            <h2
              id="platform-pillars-heading"
              className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
            >
              Privacy, safety, and speed at every step
            </h2>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {PLATFORM_PILLARS.map((pillar) => (
              <article
                key={pillar.title}
                className="fr-surface-3d fr-feature-3d fr-3d-slab rounded-2xl border border-slate-200/80 border-b-emerald-200/80 p-6 dark:border-emerald-500/20 dark:border-b-emerald-500/35"
              >
                <div
                  className="fr-3d-pedestal inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-white to-emerald-50 text-2xl dark:border-emerald-500/35 dark:from-emerald-900/70 dark:to-emerald-950/90"
                  aria-hidden="true"
                >
                  {pillar.icon}
                </div>
                <h3 className="mt-5 text-lg font-bold text-slate-900 dark:text-slate-50">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {pillar.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Bottom 3D CTA Card */}
        <section id="get-started" className="mt-20 scroll-mt-24">
          <div className="fr-nav-rim rounded-3xl p-[1px]">
            <div className="fr-surface-3d fr-3d-slab relative overflow-hidden rounded-[23px] border border-emerald-200/80 p-8 sm:p-10 dark:border-emerald-500/25">
              <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
                <div className="max-w-xl">
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
                    Ready to share or rescue food nearby?
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base dark:text-slate-300">
                    Sign up to post surplus listings or claim available food on
                    the live community board.
                  </p>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="fr-btn-3d rounded-xl bg-gradient-to-r from-green-600 via-emerald-600 to-teal-600 px-6 py-3 text-sm font-semibold text-white hover:from-green-500 hover:via-emerald-500 hover:to-teal-500 sm:text-base dark:from-emerald-500 dark:via-emerald-600 dark:to-teal-500"
                    >
                      Sign Up →
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="fr-3d-keycap rounded-xl border border-slate-300 bg-white/90 px-6 py-3 text-sm font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:bg-white sm:text-base dark:border-emerald-500/30 dark:bg-emerald-950/75 dark:text-slate-100 dark:hover:bg-emerald-900/75"
                    >
                      Login
                    </button>
                  </div>
                </div>

                {/* Decorative 3D Cube + Elevated Badge Cluster */}
                <div className="hidden items-center gap-6 pr-2 md:flex" aria-hidden="true">
                  <div className="fr-3d-pedestal rounded-2xl border border-emerald-200/80 bg-white/90 px-4 py-3 text-right dark:border-emerald-500/30 dark:bg-emerald-950/80">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      RLS + PIN Verified
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-50">
                      Ready in Seconds
                    </p>
                  </div>
                  <Landing3DCube icon="♻️" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/70 bg-white/40 py-6 backdrop-blur-sm dark:border-emerald-500/15 dark:bg-[#07100c]/50">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 dark:text-slate-400">
          <p>Food Rescue — Share Food • Reduce Waste • Nourish Lives</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="font-semibold text-green-700 hover:underline dark:text-emerald-400"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="font-semibold text-green-700 hover:underline dark:text-emerald-400"
            >
              Sign Up
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
