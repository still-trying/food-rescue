const CHAT_SEEN_PREFIX = 'food-rescue-chat-seen:'

export type ChatMessageMeta = {
  listing_id?: string
  sender_id: string
  created_at: string
}

export function getChatLastSeenMs(userId: string, listingId: string): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return 0
    }
    const raw = window.localStorage.getItem(
      `${CHAT_SEEN_PREFIX}${userId}:${listingId}`
    )
    const parsed = raw ? Number(raw) : 0
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  } catch {
    return 0
  }
}

export function markChatSeenMs(
  userId: string,
  listingId: string,
  seenAtMs = Date.now()
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return
    }
    window.localStorage.setItem(
      `${CHAT_SEEN_PREFIX}${userId}:${listingId}`,
      String(seenAtMs)
    )
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
}

export function countUnreadMessages(
  messages: readonly ChatMessageMeta[],
  currentUserId: string,
  lastSeenMs: number
): number {
  let unread = 0
  for (const msg of messages) {
    if (msg.sender_id === currentUserId) {
      continue
    }
    const createdMs = Date.parse(msg.created_at)
    if (Number.isFinite(createdMs) && createdMs > lastSeenMs) {
      unread += 1
    }
  }
  return unread
}
