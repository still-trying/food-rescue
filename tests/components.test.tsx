import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import Auth from '../src/components/Auth'
import FilterBar from '../src/components/FilterBar'
import Header from '../src/components/Header'
import ImpactDashboard from '../src/components/ImpactDashboard'
import LandingPage from '../src/components/LandingPage'
import ListingActions from '../src/components/ListingActions'
import ListingFeed from '../src/components/ListingFeed'
import ListingsMap from '../src/components/ListingsMap'
import ListingStatusBadge from '../src/components/ListingStatusBadge'
import NavTabs from '../src/components/NavTabs'
import {
  PrivateContactBox,
  PrivateDestinationBox,
} from '../src/components/PickupDetailsPanel'
import PickupChatPanel from '../src/components/PickupChatPanel'
import PublicProfileModal from '../src/components/PublicProfileModal'
import RealtimeBanner from '../src/components/RealtimeBanner'
import ThemeToggle from '../src/components/ThemeToggle'
import AmbientBackground from '../src/components/AmbientBackground'
import type { Listing } from '../src/types/listing'

function makeListing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 'listing-1',
    title: 'Paneer Biryani',
    description: 'Freshly packed boxes',
    quantity: 'Serves 6',
    category: 'cooked_meals',
    photo_url: null,
    location_text: 'Gomti Nagar, Lucknow',
    approx_latitude: 26.85,
    approx_longitude: 80.95,
    pickup_window_start: '2026-11-25T10:00:00.000Z',
    pickup_window_end: '2026-11-25T16:00:00.000Z',
    status: 'available',
    posted_by: 'donor-1',
    claimed_by: null,
    created_at: '2026-11-25T09:00:00.000Z',
    ...overrides,
  }
}

describe('React component rendering', () => {
  it('renders Header, NavTabs, RealtimeBanner, and FilterBar with accessibility attributes', () => {
    const headerHtml = renderToStaticMarkup(
      <Header
        userEmail="donor@example.com"
        loggingOut={false}
        onNavigateHome={() => {}}
        onOpenPost={() => {}}
        onOpenProfile={() => {}}
        onLogout={() => {}}
      />
    )
    assert.ok(headerHtml.includes('Food Rescue'))
    assert.ok(headerHtml.includes('donor@example.com'))
    assert.ok(headerHtml.includes('Profile'))

    const navHtml = renderToStaticMarkup(
      <NavTabs activeView="my_claims" onSelectView={() => {}} />
    )
    assert.ok(navHtml.includes('role="tablist"'))
    assert.ok(navHtml.includes('My Claims'))
    assert.ok(navHtml.includes('Impact'))

    const bannerHtml = renderToStaticMarkup(
      <RealtimeBanner
        realtimeStatus="connected"
        realtimeNotice="🟢 New surplus food has been posted."
        onDismissNotice={() => {}}
        onRefresh={() => {}}
        notificationPermission="default"
        notificationsEnabled={false}
        onToggleNotifications={() => {}}
      />
    )
    assert.ok(bannerHtml.includes('Live updates connected'))
    assert.ok(bannerHtml.includes('Enable Alerts'))
    assert.ok(bannerHtml.includes('Refresh'))

    const filterHtml = renderToStaticMarkup(
      <FilterBar
        search=""
        onSearchChange={() => {}}
        categoryFilter="all"
        onCategoryFilterChange={() => {}}
        sortBy="recommended"
        onSortByChange={() => {}}
        distanceFilter="all"
        onDistanceFilterChange={() => {}}
        onClearFilters={() => {}}
        userLocation={null}
        locationLoading={false}
        locationError=""
        onRequestLocation={() => {}}
        onClearLocation={() => {}}
      />
    )
    assert.ok(filterHtml.includes('for="filter-search"'))
    assert.ok(filterHtml.includes('Recommended'))
  })

  it('renders Auth screen with login/signup tabs, forgot password, and optional back button', () => {
    const html = renderToStaticMarkup(<Auth onAuthenticated={() => {}} />)
    assert.ok(html.includes('Food Rescue'))
    assert.ok(html.includes('Forgot password?'))
    assert.ok(html.includes('Sign Up'))

    const signupHtml = renderToStaticMarkup(
      <Auth
        initialMode="signup"
        onBack={() => {}}
        onAuthenticated={() => {}}
      />
    )
    assert.ok(signupHtml.includes('Create Account'))
    assert.ok(signupHtml.includes('Back to Home'))
  })

  it('renders LandingPage with project overview, 3D header/showcase in light and dark modes, and no testimonials', () => {
    const lightHtml = renderToStaticMarkup(
      <LandingPage onOpenAuth={() => {}} theme="light" onToggleTheme={() => {}} />
    )
    assert.ok(lightHtml.includes('Rescue good food before it'))
    assert.ok(lightHtml.includes('How It Works'))
    assert.ok(lightHtml.includes('Safety &amp; Privacy'))
    assert.ok(lightHtml.includes('Get Started'))
    assert.ok(lightHtml.includes('Privacy-First Architecture'))
    assert.ok(lightHtml.includes('fr-nav-rim'))
    assert.ok(lightHtml.includes('fr-nav-island'))
    assert.ok(lightHtml.includes('fr-tilt-card'))
    assert.ok(lightHtml.includes('fr-3d-cube'))
    assert.ok(lightHtml.includes('fr-3d-backplate'))
    assert.ok(lightHtml.includes('fr-3d-floor-grid'))
    assert.ok(lightHtml.includes('fr-3d-pedestal'))
    assert.ok(lightHtml.includes('01 Post'))
    assert.ok(lightHtml.includes('04 Handoff'))
    assert.ok(lightHtml.includes('Live Board'))
    assert.ok(lightHtml.includes('Switch to dark mode'))
    assert.ok(lightHtml.includes('Login'))
    assert.ok(lightHtml.includes('Sign Up'))
    assert.ok(!lightHtml.toLowerCase().includes('testimonial'))

    const darkHtml = renderToStaticMarkup(
      <LandingPage onOpenAuth={() => {}} theme="dark" onToggleTheme={() => {}} />
    )
    assert.ok(darkHtml.includes('fr-nav-rim'))
    assert.ok(darkHtml.includes('fr-3d-cube'))
    assert.ok(darkHtml.includes('Switch to light mode'))
  })

  it('renders ListingStatusBadge states and PrivateContactBox tel sanitization', () => {
    const endingSoon = renderToStaticMarkup(
      <ListingStatusBadge status="available" isExpired={false} isEndingSoon />
    )
    assert.ok(endingSoon.includes('Ending Soon'))

    const safeContactHtml = renderToStaticMarkup(
      <PrivateContactBox
        isClaimant
        pickupDetails={{
          pickup_address: '12 Main Rd',
          pickup_instructions: null,
          contact_phone: '+91 98765 43210',
        }}
        loading={false}
        error=""
      />
    )
    assert.ok(safeContactHtml.includes('href="tel:+919876543210"'))

    const unsafeContactHtml = renderToStaticMarkup(
      <PrivateContactBox
        isClaimant
        pickupDetails={{
          pickup_address: '12 Main Rd',
          pickup_instructions: null,
          contact_phone: 'javascript:alert(1)',
        }}
        loading={false}
        error=""
      />
    )
    assert.ok(!unsafeContactHtml.includes('href="tel:'))

    const destErrorHtml = renderToStaticMarkup(
      <PrivateDestinationBox
        listingId="l1"
        pickupDetails={null}
        loading={false}
        error="Failed to load"
        onRetry={() => {}}
      />
    )
    assert.ok(destErrorHtml.includes('Retry loading details'))
  })

  it('renders ListingFeed empty state and populated feed with dietary badges & privacy isolation', () => {
    const nowMs = new Date('2026-11-25T12:00:00.000Z').getTime()

    const emptyHtml = renderToStaticMarkup(
      <ListingFeed
        listings={[]}
        currentUserId="user-2"
        nowMs={nowMs}
        pickupDetailsById={{}}
        onRetryPickupDetails={() => {}}
        onUpdated={() => {}}
        onDeleted={() => {}}
        onRepost={() => {}}
      />
    )
    assert.ok(emptyHtml.includes('No food listings found'))

    const listing = makeListing({
      dietary_type: 'veg',
      storage_type: 'hot',
      allergens: ['Dairy', 'Nuts'],
    })

    const bystanderHtml = renderToStaticMarkup(
      <ListingFeed
        listings={[{ listing, distanceKm: 1.2 }]}
        currentUserId="bystander-1"
        nowMs={nowMs}
        pickupDetailsById={{
          'listing-1': {
            userId: 'donor-1',
            details: {
              pickup_address: 'Secret House 99',
              pickup_instructions: 'Ring bell',
              contact_phone: '+919876543210',
            },
            loading: false,
            error: '',
          },
        }}
        onRetryPickupDetails={() => {}}
        onUpdated={() => {}}
        onDeleted={() => {}}
        onRepost={() => {}}
      />
    )
    assert.ok(bystanderHtml.includes('Paneer Biryani'))
    assert.ok(bystanderHtml.includes('Vegetarian'))
    assert.ok(bystanderHtml.includes('Keep Hot'))
    assert.ok(bystanderHtml.includes('Dairy, Nuts'))
    assert.ok(bystanderHtml.includes('Claim Food'))
    assert.ok(!bystanderHtml.includes('Secret House 99'))
    assert.ok(!bystanderHtml.includes('+919876543210'))
  })

  it('renders ImpactDashboard and ListingsMap cleanly', () => {
    const nowMs = new Date('2026-11-25T12:00:00.000Z').getTime()
    const listings = [
      makeListing({
        id: 'l1',
        status: 'picked_up',
        posted_by: 'u1',
      }),
      makeListing({
        id: 'l2',
        status: 'available',
      }),
    ]

    const impactHtml = renderToStaticMarkup(
      <ImpactDashboard listings={listings} currentUserId="u1" nowMs={nowMs} />
    )
    assert.ok(impactHtml.includes('Rescues Completed'))
    assert.ok(impactHtml.includes('Your Personal Impact'))

    const mapHtml = renderToStaticMarkup(
      <ListingsMap
        listings={[{ listing: listings[1]!, distanceKm: 0.8 }]}
        userLocation={{ latitude: 26.85, longitude: 80.95 }}
        distanceFilter="5"
        currentUserId="u1"
      />
    )
    assert.ok(mapHtml.includes('OpenStreetMap'))
    assert.ok(mapHtml.includes('Paneer Biryani'))
  })

  it('renders ThemeToggle and AmbientBackground cleanly for dark and light modes', () => {
    const lightToggle = renderToStaticMarkup(
      <ThemeToggle theme="light" onToggle={() => {}} />
    )
    assert.ok(lightToggle.includes('Switch to dark mode'))
    assert.ok(lightToggle.includes('aria-pressed="false"'))

    const darkToggle = renderToStaticMarkup(
      <ThemeToggle theme="dark" onToggle={() => {}} />
    )
    assert.ok(darkToggle.includes('Switch to light mode'))
    assert.ok(darkToggle.includes('aria-pressed="true"'))

    const bgHtml = renderToStaticMarkup(<AmbientBackground />)
    assert.ok(bgHtml.includes('aria-hidden="true"'))
    assert.ok(bgHtml.includes('fr-orb-emerald'))
  })

  it('enforces donor vs claimant role separation on 2-step PIN handoff', () => {
    const claimedListing = makeListing({
      status: 'claimed',
      posted_by: 'donor-1',
      claimed_by: 'claimant-1',
    })

    const donorHtml = renderToStaticMarkup(
      <ListingActions
        listing={claimedListing}
        currentUserId="donor-1"
        isOwner
        isClaimant={false}
        isExpired={false}
        onUpdated={() => {}}
        onDeleted={() => {}}
        onEdit={() => {}}
        onRepost={() => {}}
        onError={() => {}}
        refreshListing={async () => true}
      />
    )
    assert.ok(donorHtml.includes('Show Pickup PIN'))
    assert.ok(!donorHtml.includes('Confirm Handoff'))
    assert.ok(!donorHtml.includes('Mark as Picked Up'))

    const claimantHtml = renderToStaticMarkup(
      <ListingActions
        listing={claimedListing}
        currentUserId="claimant-1"
        isOwner={false}
        isClaimant
        isExpired={false}
        onUpdated={() => {}}
        onDeleted={() => {}}
        onEdit={() => {}}
        onRepost={() => {}}
        onError={() => {}}
        refreshListing={async () => true}
      />
    )
    assert.ok(claimantHtml.includes('Confirm Handoff'))
    assert.ok(claimantHtml.includes('4-digit pickup PIN'))
    assert.ok(!claimantHtml.includes('Show Pickup PIN'))
    assert.ok(!claimantHtml.includes('Mark as Picked Up'))
  })

  it('renders unread chat badge on claimed listing cards and role-specific quick chips in PickupChatPanel', () => {
    const nowMs = new Date('2026-11-25T12:00:00.000Z').getTime()
    const claimed = makeListing({
      status: 'claimed',
      posted_by: 'donor-1',
      claimed_by: 'claimant-1',
    })

    const feedHtml = renderToStaticMarkup(
      <ListingFeed
        listings={[{ listing: claimed, distanceKm: 0.5 }]}
        currentUserId="claimant-1"
        nowMs={nowMs}
        pickupDetailsById={{}}
        unreadChatById={{ 'listing-1': 2 }}
        onRetryPickupDetails={() => {}}
        onUpdated={() => {}}
        onDeleted={() => {}}
        onRepost={() => {}}
      />
    )
    assert.ok(feedHtml.includes('Open Pickup Chat'))
    assert.ok(feedHtml.includes('2 new'))

    const claimantChatHtml = renderToStaticMarkup(
      <PickupChatPanel
        listingId="listing-1"
        currentUserId="claimant-1"
        donorId="donor-1"
      />
    )
    assert.ok(claimantChatHtml.includes('On my way'))
    assert.ok(claimantChatHtml.includes('Arrived at pickup'))

    const donorChatHtml = renderToStaticMarkup(
      <PickupChatPanel
        listingId="listing-1"
        currentUserId="donor-1"
        donorId="donor-1"
      />
    )
    assert.ok(donorChatHtml.includes('Food is ready for pickup'))
  })

  it('renders PublicProfileModal, donor trust pill, and post-pickup star rating UI', () => {
    const profileHtml = renderToStaticMarkup(
      <PublicProfileModal
        targetUserId="donor-1"
        currentUserId="claimant-1"
        isBlocked={false}
        onBlockUser={async () => true}
        onUnblockUser={async () => true}
        onClose={() => {}}
        summary={{
          user_id: 'donor-1',
          display_name: 'Asha',
          organization_name: 'Hope Kitchen',
          organization_type: 'restaurant',
          bio: 'Sharing fresh evening surplus meals.',
          is_verified: true,
          member_since: '2026-01-15T00:00:00.000Z',
          posted_count: 14,
          donated_rescues_count: 12,
          claimed_count: 2,
          picked_up_claims_count: 2,
          avg_rating: 4.9,
          rating_count: 8,
          reliability_pct: 96,
        }}
      />
    )
    assert.ok(profileHtml.includes('Hope Kitchen'))
    assert.ok(profileHtml.includes('Verified Organization'))
    assert.ok(profileHtml.includes('4.9 (8)'))
    assert.ok(profileHtml.includes('96% reliable'))
    assert.ok(profileHtml.includes('Block User'))

    const pickedUp = makeListing({
      status: 'picked_up',
      posted_by: 'donor-1',
      claimed_by: 'claimant-1',
    })
    const actionsHtml = renderToStaticMarkup(
      <ListingActions
        listing={pickedUp}
        currentUserId="claimant-1"
        isOwner={false}
        isClaimant
        isExpired={false}
        onUpdated={() => {}}
        onDeleted={() => {}}
        onEdit={() => {}}
        onRepost={() => {}}
        onError={() => {}}
        refreshListing={async () => true}
      />
    )
    assert.ok(actionsHtml.includes('Rate donor experience'))
    assert.ok(actionsHtml.includes('Rate 5 stars'))
  })
})

