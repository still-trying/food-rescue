import { useState } from 'react'
import type { UserTrustSummary } from '../types/listing'
import {
  formatOrganizationType,
  formatPublicUserName,
  formatTrustBadgeText,
} from '../utils/trust'

type Props = {
  targetUserId: string
  currentUserId: string | null
  summary: UserTrustSummary | null
  isBlocked: boolean
  onBlockUser: (userId: string) => Promise<boolean>
  onUnblockUser: (userId: string) => Promise<boolean>
  onClose: () => void
}

export default function PublicProfileModal({
  targetUserId,
  currentUserId,
  summary,
  isBlocked,
  onBlockUser,
  onUnblockUser,
  onClose,
}: Props) {
  const [updatingBlock, setUpdatingBlock] = useState(false)
  const isSelf = currentUserId === targetUserId
  const displayName = formatPublicUserName(summary)
  const memberSinceLabel = summary?.member_since
    ? new Date(summary.member_since).toLocaleDateString([], {
        month: 'short',
        year: 'numeric',
      })
    : null

  const handleToggleBlock = async () => {
    if (updatingBlock || isSelf) return
    setUpdatingBlock(true)
    try {
      if (isBlocked) {
        await onUnblockUser(targetUserId)
      } else {
        const blocked = await onBlockUser(targetUserId)
        if (blocked) {
          onClose()
        }
      }
    } finally {
      setUpdatingBlock(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-profile-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 backdrop-blur-sm"
    >
      <div className="fr-surface-3d w-full max-w-md rounded-2xl border border-slate-200/80 p-6 dark:border-emerald-500/25">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="public-profile-title"
              className="text-xl font-bold text-slate-900 dark:text-slate-50"
            >
              {displayName}
            </h2>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              {formatOrganizationType(summary?.organization_type)}
              {memberSinceLabel ? ` · Member since ${memberSinceLabel}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close community profile"
            className="text-lg font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            ×
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {summary?.is_verified && (
            <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 dark:border-sky-500/30 dark:bg-sky-950/70 dark:text-sky-300">
              ✓ Verified Organization (25 active limit)
            </span>
          )}
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300">
            {formatTrustBadgeText(summary)}
          </span>
        </div>

        {summary?.bio && (
          <p className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 text-sm text-slate-700 dark:border-emerald-500/15 dark:bg-emerald-950/40 dark:text-slate-200">
            {summary.bio}
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 dark:border-emerald-500/20 dark:bg-emerald-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Listings Posted
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
              {summary?.posted_count ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary?.donated_rescues_count ?? 0} completed
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 dark:border-emerald-500/20 dark:bg-emerald-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Pickups Completed
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
              {summary?.picked_up_claims_count ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              of {summary?.claimed_count ?? 0} claimed
            </p>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          {!isSelf && (
            <button
              type="button"
              onClick={() => void handleToggleBlock()}
              disabled={updatingBlock}
              className="flex-1 rounded-xl border border-red-200 bg-red-50/90 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80"
            >
              {updatingBlock
                ? 'Updating...'
                : isBlocked
                  ? 'Unblock User'
                  : '🚫 Block User'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="fr-btn-3d flex-1 rounded-xl bg-green-600 py-2.5 text-sm font-semibold text-white hover:bg-green-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
