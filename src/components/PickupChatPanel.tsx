import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { markChatSeenMs } from '../utils/chatUnread'

type MessageRow = {
  id: string
  listing_id: string
  sender_id: string
  body: string
  created_at: string
}

type Props = {
  listingId: string
  currentUserId: string
  donorId: string
}

const CLAIMANT_QUICK_CHIPS = [
  '🚗 On my way',
  '📍 Arrived at pickup',
  '🙏 Thank you!',
] as const

const DONOR_QUICK_CHIPS = [
  '📦 Food is ready for pickup',
  '🚪 Wait at main entrance',
] as const

export default function PickupChatPanel({
  listingId,
  currentUserId,
  donorId,
}: Props) {
  const [messages, setMessages] = useState<MessageRow[]>([])
  const [loading, setLoading] = useState(true)
  const [unavailableNotice, setUnavailableNotice] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true

    const loadMessages = async () => {
      const { data, error: fetchError } = await supabase
        .from('listing_messages')
        .select('id, listing_id, sender_id, body, created_at')
        .eq('listing_id', listingId)
        .order('created_at', { ascending: true })
        .limit(100)

      if (!mounted) return

      if (fetchError) {
        setUnavailableNotice(
          'In-app chat requires applying the latest Supabase migration (`listing_messages`).'
        )
        setLoading(false)
        return
      }

      setMessages(data ?? [])
      markChatSeenMs(currentUserId, listingId)
      setLoading(false)
    }

    void loadMessages()

    const channel = supabase
      .channel(`listing-chat:${listingId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'listing_messages',
          filter: `listing_id=eq.${listingId}`,
        },
        (payload) => {
          if (!mounted) return
          const inserted = payload.new as MessageRow
          markChatSeenMs(currentUserId, listingId)
          setMessages((prev) =>
            prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
          )
        }
      )
      .subscribe()

    return () => {
      mounted = false
      void supabase.removeChannel(channel)
    }
  }, [listingId, currentUserId])

  const sendMessage = async (rawBody: string, clearDraft = false) => {
    const trimmed = rawBody.trim()
    if (!trimmed || sending) return

    setError('')
    setSending(true)

    try {
      const { data, error: sendError } = await supabase.rpc(
        'send_listing_message',
        {
          p_listing_id: listingId,
          p_body: trimmed,
        }
      )

      if (sendError || !data) {
        const msg = sendError?.message.toLowerCase() ?? ''
        setError(
          msg.includes('could not find')
            ? 'In-app chat requires applying the latest Supabase migration.'
            : msg.includes('rate limit')
              ? 'Slow down a bit — maximum 10 messages per minute.'
              : 'Unable to send message. Please try again.'
        )
        return
      }

      if (clearDraft) {
        setDraft('')
      }
      markChatSeenMs(currentUserId, listingId)
      setMessages((prev) =>
        prev.some((m) => m.id === data.id) ? prev : [...prev, data]
      )
    } catch {
      setError('Something went wrong while sending your message.')
    } finally {
      setSending(false)
    }
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    await sendMessage(draft, true)
  }

  const quickChips =
    currentUserId === donorId ? DONOR_QUICK_CHIPS : CLAIMANT_QUICK_CHIPS

  if (unavailableNotice) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-xs text-slate-600 dark:border-emerald-500/20 dark:bg-emerald-950/40 dark:text-slate-300">
        {unavailableNotice}
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 dark:border-emerald-500/20 dark:bg-[#0a1410]/80">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        💬 Pickup Chat
      </p>

      <div className="mt-2 max-h-44 space-y-2 overflow-y-auto pr-1">
        {loading ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Loading messages...
          </p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No messages yet. Coordinate pickup timing here.
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === currentUserId
            const senderLabel = isMine
              ? 'You'
              : msg.sender_id === donorId
                ? 'Donor'
                : 'Claimant'
            return (
              <div
                key={msg.id}
                className={`rounded-lg px-3 py-2 text-xs ${
                  isMine
                    ? 'ml-6 bg-green-600 text-white dark:bg-emerald-600'
                    : 'mr-6 border border-slate-200 bg-white text-slate-800 dark:border-emerald-500/20 dark:bg-emerald-950/70 dark:text-slate-100'
                }`}
              >
                <p className="font-semibold opacity-80">{senderLabel}</p>
                <p className="mt-0.5 break-words">{msg.body}</p>
              </div>
            )
          })
        )}
      </div>

      {error && (
        <p className="mt-2 text-xs text-red-600 dark:text-red-300" role="alert">
          {error}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {quickChips.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={sending}
            onClick={() => void sendMessage(chip, false)}
            className="rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 transition hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/70"
          >
            {chip}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => void handleSend(e)} className="mt-2 flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          placeholder="Write a message..."
          disabled={sending}
          aria-label="Pickup chat message"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-green-600 dark:border-emerald-500/25 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-emerald-400"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          {sending ? '...' : 'Send'}
        </button>
      </form>
    </div>
  )
}

