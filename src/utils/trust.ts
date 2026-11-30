import type { OrganizationType, UserTrustSummary } from '../types/listing'

const ORG_TYPE_LABELS: Record<OrganizationType, string> = {
  individual: 'Community Member',
  restaurant: 'Restaurant',
  bakery: 'Bakery / Cafe',
  ngo: 'NGO / Shelter',
  catering: 'Catering',
  grocery: 'Grocery',
}

export function formatOrganizationType(
  orgType: OrganizationType | null | undefined
): string {
  return orgType ? ORG_TYPE_LABELS[orgType] : 'Community Member'
}

export function formatPublicUserName(
  summary: Pick<
    UserTrustSummary,
    'display_name' | 'organization_name' | 'organization_type'
  > | null
    | undefined
): string {
  if (!summary) {
    return 'Community Donor'
  }
  return (
    summary.organization_name?.trim() ||
    summary.display_name?.trim() ||
    formatOrganizationType(summary.organization_type)
  )
}

export function formatTrustBadgeText(
  summary: Pick<
    UserTrustSummary,
    'avg_rating' | 'rating_count' | 'reliability_pct'
  > | null
    | undefined
): string {
  if (!summary) {
    return 'Community Donor'
  }

  const parts: string[] = []
  if (summary.avg_rating !== null && summary.rating_count > 0) {
    parts.push(`⭐ ${Number(summary.avg_rating).toFixed(1)} (${summary.rating_count})`)
  }
  if (summary.reliability_pct !== null) {
    parts.push(`${summary.reliability_pct}% reliable`)
  }

  return parts.length > 0 ? parts.join(' · ') : 'New member'
}
