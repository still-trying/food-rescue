import { useRef, useState, type MouseEvent } from 'react'

type StageId = 'post' | 'discover' | 'claim' | 'handoff'

type LifecycleStage = {
  id: StageId
  tabLabel: string
  badge: string
  urgencyBadge: string
  categoryLine: string
  title: string
  subtitle: string
  emoji: string
  tags: readonly string[]
  topFloaterLabel: string
  topFloaterValue: string
  bottomFloaterTitle: string
  bottomFloaterNote: string
}

const LIFECYCLE_STAGES: readonly LifecycleStage[] = [
  {
    id: 'post',
    tabLabel: '01 Post',
    badge: '● Post Listing Flow',
    urgencyBadge: '✨ AI Autofill Ready',
    categoryLine: '🍛 Cooked Meals · Vegetarian',
    title: 'Fresh Surplus Meal Trays',
    subtitle: '📍 Broad neighborhood area published first',
    emoji: '🍱',
    tags: ['🌱 Vegetarian', '🔥 Keep Hot', '🖼️ EXIF Stripped'],
    topFloaterLabel: 'Privacy Guard',
    topFloaterValue: 'PII Check Active',
    bottomFloaterTitle: 'Exact Address Vault',
    bottomFloaterNote: 'Locked behind RLS',
  },
  {
    id: 'discover',
    tabLabel: '02 Discover',
    badge: '● Live Feed & Map',
    urgencyBadge: '⚡ Rescue Score Ranked',
    categoryLine: '🥖 Bakery · Evening Surplus',
    title: 'Warm Artisan Bread Loaves',
    subtitle: '🗺️ Sorted by urgency, distance & category',
    emoji: '🥖',
    tags: ['📍 Within 1–10 km', '⏰ Expiry Risk', '🔔 Live Alerts'],
    topFloaterLabel: 'Proximity Radar',
    topFloaterValue: 'Haversine + OSM Map',
    bottomFloaterTitle: 'Realtime Sync',
    bottomFloaterNote: 'WebSocket Feed',
  },
  {
    id: 'claim',
    tabLabel: '03 Claim',
    badge: '● Atomic Claim Lock',
    urgencyBadge: '🔒 Reserved Safely',
    categoryLine: '🛒 Groceries · Refrigerated',
    title: 'Packed Fresh Produce Boxes',
    subtitle: '🔓 Unlocks private pickup address & chat',
    emoji: '🤝',
    tags: ['❄️ Refrigerated', '💬 Donor Chat', '📞 Protected Phone'],
    topFloaterLabel: 'Concurrency Guard',
    topFloaterValue: 'Single Claimant Lock',
    bottomFloaterTitle: 'Private Details',
    bottomFloaterNote: 'Visible to Claimant',
  },
  {
    id: 'handoff',
    tabLabel: '04 Handoff',
    badge: '● 2-Step PIN Verify',
    urgencyBadge: '♻️ Impact Recorded',
    categoryLine: '🥗 Rescued · Verified Pickup',
    title: 'Confirmed Meal Handoff',
    subtitle: '🔑 Donor & claimant confirm with 4-digit PIN',
    emoji: '✅',
    tags: ['🔑 4-Digit PIN', '🍽️ Meals Saved', '🌿 CO₂e Avoided'],
    topFloaterLabel: 'Handoff Status',
    topFloaterValue: 'Marked Picked Up',
    bottomFloaterTitle: '4-Digit PIN',
    bottomFloaterNote: 'Sample: 4 • 8 • 2 • 9',
  },
] as const

const PIN_DIGITS = ['4', '8', '2', '9'] as const

export function Landing3DCube({ icon = '🍱' }: { icon?: string }) {
  return (
    <div className="fr-3d-cube-wrap" aria-hidden="true">
      <div className="fr-3d-cube">
        <div className="fr-3d-cube-face fr-cube-front text-lg">{icon}</div>
        <div className="fr-3d-cube-face fr-cube-back text-lg">♻️</div>
        <div className="fr-3d-cube-face fr-cube-right text-lg">🥗</div>
        <div className="fr-3d-cube-face fr-cube-left text-lg">🔑</div>
        <div className="fr-3d-cube-face fr-cube-top text-lg">📍</div>
        <div className="fr-3d-cube-face fr-cube-bottom text-lg">🤝</div>
      </div>
    </div>
  )
}

export default function Landing3DShowcase() {
  const [activeStageId, setActiveStageId] = useState<StageId>('post')
  const cardRef = useRef<HTMLDivElement | null>(null)

  const activeStage =
    LIFECYCLE_STAGES.find((stage) => stage.id === activeStageId) ??
    LIFECYCLE_STAGES[0]!

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current
    if (!el) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return

    const xRatio = (event.clientX - rect.left) / rect.width - 0.5
    const yRatio = (event.clientY - rect.top) / rect.height - 0.5

    const rotateY = (-10 + xRatio * 14).toFixed(2)
    const rotateX = (6 - yRatio * 12).toFixed(2)

    el.style.setProperty('--rx', `${rotateX}deg`)
    el.style.setProperty('--ry', `${rotateY}deg`)
  }

  const handleMouseLeave = () => {
    const el = cardRef.current
    if (!el) return
    el.style.setProperty('--rx', '6deg')
    el.style.setProperty('--ry', '-10deg')
  }

  return (
    <div
      className="fr-perspective-stage relative py-4 sm:py-6"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {/* 3D Tilted Perspective Floor Grid */}
      <div
        aria-hidden="true"
        className="fr-3d-floor-grid pointer-events-none absolute -bottom-10 left-1/2 h-44 w-[112%] -translate-x-1/2 rounded-full opacity-85"
      />

      {/* Interactive 3D Stage Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Preview rescue lifecycle stages"
        className="relative z-20 mx-auto mb-6 flex max-w-md flex-wrap justify-center gap-1.5 rounded-2xl border border-emerald-200/80 bg-white/85 p-1.5 shadow-sm backdrop-blur-md dark:border-emerald-500/25 dark:bg-[#0a1813]/85"
      >
        {LIFECYCLE_STAGES.map((stage) => {
          const isSelected = stage.id === activeStageId
          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveStageId(stage.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                isSelected
                  ? 'fr-3d-keycap bg-gradient-to-r from-green-600 to-emerald-600 text-white dark:from-emerald-500 dark:to-teal-500'
                  : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 dark:text-slate-300 dark:hover:bg-emerald-900/50 dark:hover:text-emerald-200'
              }`}
            >
              {stage.tabLabel}
            </button>
          )
        })}
      </div>

      <div className="relative mx-auto max-w-md lg:max-w-none">
        {/* Soft volumetric halo */}
        <div
          className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-emerald-400/28 via-teal-300/20 to-amber-300/28 blur-2xl dark:from-emerald-500/25 dark:via-teal-500/14 dark:to-amber-500/18"
          aria-hidden="true"
        />

        {/* 3D Interactive Scene Container */}
        <div ref={cardRef} className="fr-tilt-card fr-3d-scene relative">
          {/* Recessed 3D Backplate for physical stack depth */}
          <div
            aria-hidden="true"
            className="fr-3d-backplate pointer-events-none absolute inset-0 rounded-3xl border border-emerald-300/60 dark:border-emerald-400/25"
          />

          {/* True 3D Spinning Glass Cube in upper-right Z-space */}
          <div className="fr-3d-floater-deep pointer-events-none absolute -right-3 -top-7 z-30 hidden sm:block">
            <Landing3DCube icon={activeStage.emoji} />
          </div>

          {/* Floating 3D Satellite Widget (Top Left) */}
          <div className="fr-3d-floater absolute -left-3 -top-5 z-20 hidden items-center gap-2.5 rounded-2xl border border-emerald-200/90 bg-white/95 px-3.5 py-2 shadow-lg backdrop-blur-md sm:flex dark:border-emerald-400/35 dark:bg-[#0d1f18]/95">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-base dark:bg-emerald-900/80"
              aria-hidden="true"
            >
              📡
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                {activeStage.topFloaterLabel}
              </p>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {activeStage.topFloaterValue}
              </p>
            </div>
          </div>

          {/* Main Beveled 3D Card Slab */}
          <div className="fr-surface-3d fr-3d-slab relative rounded-3xl border border-white/90 border-b-emerald-200/90 border-r-emerald-200/70 p-6 sm:p-7 dark:border-emerald-400/25 dark:border-b-emerald-500/35 dark:border-r-emerald-500/25">
            <div className="fr-depth-layer-1 flex flex-wrap items-center justify-between gap-2 pr-0 sm:pr-10">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/80 dark:text-emerald-300">
                {activeStage.badge}
              </span>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/80 dark:text-amber-300">
                {activeStage.urgencyBadge}
              </span>
            </div>

            {/* Inner Elevated Z-Layer Card */}
            <div className="fr-depth-layer-2 mt-5 rounded-2xl border border-slate-200/85 border-b-[3px] border-b-emerald-200/80 bg-white/95 p-5 shadow-md dark:border-emerald-500/25 dark:border-b-emerald-500/35 dark:bg-[#0c1914]/95">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {activeStage.categoryLine}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-50">
                    {activeStage.title}
                  </h2>
                  <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">
                    {activeStage.subtitle}
                  </p>
                </div>
                <div className="fr-3d-pedestal flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-2xl text-white">
                  {activeStage.emoji}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {activeStage.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/70 dark:text-emerald-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* 3D Extruded Lifecycle Step Tiles */}
            <div className="fr-depth-layer-1 mt-5 grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveStageId('claim')}
                className={`rounded-xl border border-b-[3px] p-3 text-center transition ${
                  activeStageId === 'claim'
                    ? 'border-emerald-400 bg-emerald-50/95 dark:border-emerald-400/60 dark:bg-emerald-900/60'
                    : 'border-slate-200/80 bg-white/85 hover:border-emerald-300 dark:border-emerald-500/20 dark:bg-emerald-950/50 dark:hover:border-emerald-400/40'
                }`}
              >
                <p className="text-xs font-bold text-green-700 dark:text-emerald-300">
                  1. Claim
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Atomic lock
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActiveStageId('discover')}
                className={`rounded-xl border border-b-[3px] p-3 text-center transition ${
                  activeStageId === 'discover'
                    ? 'border-sky-400 bg-sky-50/95 dark:border-sky-400/60 dark:bg-sky-900/50'
                    : 'border-slate-200/80 bg-white/85 hover:border-sky-300 dark:border-emerald-500/20 dark:bg-emerald-950/50 dark:hover:border-sky-400/40'
                }`}
              >
                <p className="text-xs font-bold text-blue-700 dark:text-sky-300">
                  2. Locate
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Area &amp; Map
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActiveStageId('handoff')}
                className={`rounded-xl border border-b-[3px] p-3 text-center transition ${
                  activeStageId === 'handoff'
                    ? 'border-indigo-400 bg-indigo-50/95 dark:border-indigo-400/60 dark:bg-indigo-900/50'
                    : 'border-slate-200/80 bg-white/85 hover:border-indigo-300 dark:border-emerald-500/20 dark:bg-emerald-950/50 dark:hover:border-indigo-400/40'
                }`}
              >
                <p className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  3. PIN
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  4-digit handoff
                </p>
              </button>
            </div>
          </div>

          {/* Floating 3D Keycap PIN / Vault Badge (Bottom Right) */}
          <div className="fr-3d-floater-deep absolute -bottom-5 -right-2 z-20 hidden rounded-2xl border border-indigo-200/90 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md sm:block dark:border-indigo-400/35 dark:bg-[#0d1924]/95">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              🔐 {activeStage.bottomFloaterTitle}
            </p>
            {activeStageId === 'handoff' ? (
              <div className="mt-1.5 flex gap-1">
                {PIN_DIGITS.map((digit) => (
                  <span
                    key={digit}
                    className="fr-3d-keycap inline-flex h-6 w-6 items-center justify-center rounded-md border border-indigo-200 bg-indigo-50 text-xs font-extrabold text-indigo-800 dark:border-indigo-400/40 dark:bg-indigo-950 dark:text-indigo-200"
                  >
                    {digit}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-0.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                {activeStage.bottomFloaterNote}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
