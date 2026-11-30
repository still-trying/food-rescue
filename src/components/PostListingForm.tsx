import { useEffect, useMemo, useRef, useState } from 'react'
import {
  COMMON_ALLERGENS,
  DIETARY_OPTIONS,
  FOOD_CATEGORIES,
  formatCategoryLabel,
  isValidCategory,
  STORAGE_OPTIONS,
} from '../constants/categories'
import { supabase } from '../lib/supabase'
import type { DietaryType, Listing, StorageType } from '../types/listing'
import { toLocalDateTimeInputValue } from '../utils/date'
import { geocodeLocation } from '../utils/geocoding'
import {
  assessPhotoQuality,
  detectImageMimeFromBytes,
  MAX_PHOTO_SIZE_BYTES,
  type PreparedPhoto,
  prepareFoodPhotoForUpload,
} from '../utils/imageProcessor'
import { isValidE164Phone, normalizePhoneE164 } from '../utils/phone'
import {
  assessFoodSafetyRisk,
  detectPublicPiiLeak,
  suggestCategoryFromText,
} from '../utils/smartRescue'

type Props = {
  userId: string
  initialDraft?: Partial<Listing> | null
  onCreated: (listing: Listing) => void
  onCancel: () => void
}

type AiPhotoAutofillResponse = {
  isFood?: boolean
  title?: string
  category?: string
  quantity?: string
  description?: string
  safetyNotes?: string
  dietaryType?: DietaryType | null
  storageType?: StorageType | null
  allergens?: string[]
  qualityWarning?: string
}

const START_GRACE_MS = 5 * 60 * 1000

function getDefaultPickupWindow(): { start: string; end: string } {
  const now = new Date()
  const start = new Date(now.getTime() + 5 * 60 * 1000)
  const end = new Date(start.getTime() + 3 * 60 * 60 * 1000)
  return {
    start: toLocalDateTimeInputValue(start),
    end: toLocalDateTimeInputValue(end),
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const base64 = result.split(',')[1] ?? ''
      resolve(base64)
    }
    reader.onerror = () => reject(new Error('Failed to encode photo.'))
    reader.readAsDataURL(blob)
  })
}

export default function PostListingForm({
  userId,
  initialDraft = null,
  onCreated,
  onCancel,
}: Props) {
  const [defaultWindow] = useState(getDefaultPickupWindow)
  const [title, setTitle] = useState(initialDraft?.title ?? '')
  const [description, setDescription] = useState(initialDraft?.description ?? '')
  const [category, setCategory] = useState(initialDraft?.category ?? '')
  const [quantity, setQuantity] = useState(initialDraft?.quantity ?? '')
  const [location, setLocation] = useState(initialDraft?.location_text ?? '')
  const [pickupAddress, setPickupAddress] = useState('')
  const [pickupInstructions, setPickupInstructions] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [pickupStart, setPickupStart] = useState(defaultWindow.start)
  const [pickupEnd, setPickupEnd] = useState(defaultWindow.end)
  const [dietaryType, setDietaryType] = useState<DietaryType | ''>(
    initialDraft?.dietary_type ?? ''
  )
  const [storageType, setStorageType] = useState<StorageType | ''>(
    initialDraft?.storage_type ?? ''
  )
  const [allergens, setAllergens] = useState<string[]>(
    initialDraft?.allergens ?? []
  )
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)

  const [aiLoading, setAiLoading] = useState(false)
  const [aiNotice, setAiNotice] = useState('')
  const [photoQualityIssues, setPhotoQualityIssues] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const previewUrlRef = useRef<string | null>(null)
  const preparedPhotoCacheRef = useRef<{
    file: File
    prepared: PreparedPhoto
  } | null>(null)

  const getPreparedPhoto = async (selectedFile: File): Promise<PreparedPhoto> => {
    if (preparedPhotoCacheRef.current?.file === selectedFile) {
      return preparedPhotoCacheRef.current.prepared
    }
    const prepared = await prepareFoodPhotoForUpload(selectedFile)
    preparedPhotoCacheRef.current = { file: selectedFile, prepared }
    return prepared
  }

  const revokePreviewUrl = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      revokePreviewUrl()
    }
  }, [])

  const toggleAllergen = (allergen: string) => {
    setAllergens((prev) =>
      prev.includes(allergen)
        ? prev.filter((item) => item !== allergen)
        : [...prev, allergen]
    )
  }

  const clearPhotoSelection = () => {
    revokePreviewUrl()
    preparedPhotoCacheRef.current = null
    setPhotoPreviewUrl(null)
    setPhoto(null)
    setAiNotice('')
    setPhotoQualityIssues([])
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const cleanupUploadedPhoto = async (path: string | null) => {
    if (!path) {
      return
    }
    const { error: cleanupError } = await supabase.storage
      .from('listing-photos')
      .remove([path])

    if (cleanupError && import.meta.env.DEV) {
      console.error('Photo cleanup error:', cleanupError)
    }
  }

  const handlePhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('')
    setAiNotice('')
    const selectedFile = e.target.files?.[0] ?? null

    if (!selectedFile) {
      clearPhotoSelection()
      return
    }

    if (selectedFile.size > MAX_PHOTO_SIZE_BYTES) {
      setError('Image size must be 5 MB or smaller.')
      clearPhotoSelection()
      return
    }

    const detectedMime = await detectImageMimeFromBytes(selectedFile)
    if (!detectedMime) {
      setError('Please select a valid JPG, PNG, or WebP image.')
      clearPhotoSelection()
      return
    }

    revokePreviewUrl()
    const nextUrl = URL.createObjectURL(selectedFile)
    previewUrlRef.current = nextUrl
    setPhotoPreviewUrl(nextUrl)
    setPhoto(selectedFile)
    setPhotoQualityIssues([])

    try {
      const quality = await assessPhotoQuality(selectedFile)
      if (!quality.isAcceptable) {
        setPhotoQualityIssues(quality.issues)
      }
    } catch {
      // Ignore quality analysis errors when browser canvas cannot decode metadata.
    }
  }

  const handleAiAutofill = async () => {
    if (!photo || aiLoading || loading) {
      return
    }

    setError('')
    setAiNotice('')
    setAiLoading(true)

    try {
      const prepared = await getPreparedPhoto(photo)
      const imageBase64 = await blobToBase64(prepared.blob)

      const { data, error: fnError } =
        await supabase.functions.invoke<AiPhotoAutofillResponse>(
          'analyze-food-photo',
          {
            body: {
              imageBase64,
              mimeType: prepared.contentType,
            },
          }
        )

      if (fnError || !data) {
        setAiNotice(
          'AI autofill is unavailable right now (deploy the `analyze-food-photo` Edge Function with GEMINI_API_KEY to enable it). You can fill in the details manually.'
        )
        return
      }

      if (data.isFood === false) {
        setError(
          'The selected image does not appear to show food. Please upload a clear food photo.'
        )
        return
      }

      if (data.title && !title.trim()) {
        setTitle(data.title.slice(0, 100))
      }
      if (data.category && isValidCategory(data.category) && !category) {
        setCategory(data.category)
      }
      if (data.quantity && !quantity.trim()) {
        setQuantity(data.quantity.slice(0, 100))
      }
      if (data.description && !description.trim()) {
        setDescription(data.description.slice(0, 1000))
      }
      if (
        data.dietaryType &&
        !dietaryType &&
        DIETARY_OPTIONS.some((opt) => opt.value === data.dietaryType)
      ) {
        setDietaryType(data.dietaryType)
      }
      if (
        data.storageType &&
        !storageType &&
        STORAGE_OPTIONS.some((opt) => opt.value === data.storageType)
      ) {
        setStorageType(data.storageType)
      }
      if (
        Array.isArray(data.allergens) &&
        data.allergens.length > 0 &&
        allergens.length === 0
      ) {
        const validAllergens = data.allergens.filter((item) =>
          COMMON_ALLERGENS.includes(item)
        )
        if (validAllergens.length > 0) {
          setAllergens(Array.from(new Set(validAllergens)))
        }
      }
      if (data.qualityWarning?.trim()) {
        setPhotoQualityIssues((prev) =>
          Array.from(new Set([...prev, data.qualityWarning!.trim()]))
        )
      }

      setAiNotice(
        data.safetyNotes
          ? `✨ Suggested details filled. Note: ${data.safetyNotes}`
          : '✨ Suggested details filled from photo. Please review before posting.'
      )
    } catch {
      setAiNotice(
        'Unable to analyze the photo right now. You can continue filling in the form manually.'
      )
    } finally {
      setAiLoading(false)
    }
  }

  const suggestedCategory = useMemo(() => {
    if (category) return null
    return suggestCategoryFromText(`${title} ${description}`)
  }, [category, title, description])

  const publicPiiWarnings = useMemo(() => {
    const locationWarnings = detectPublicPiiLeak(location)
    const descriptionWarnings = detectPublicPiiLeak(description)
    return Array.from(new Set([...locationWarnings, ...descriptionWarnings]))
  }, [location, description])

  const foodSafetyAssessment = useMemo(
    () => assessFoodSafetyRisk(`${title} ${description}`),
    [title, description]
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (loading) {
      return
    }

    setError('')

    const trimmedTitle = title.trim()
    const trimmedDescription = description.trim()
    const trimmedQuantity = quantity.trim()
    const trimmedLocation = location.trim()
    const trimmedPickupAddress = pickupAddress.trim()
    const trimmedPickupInstructions = pickupInstructions.trim()
    const normalizedContactPhone = normalizePhoneE164(contactPhone)

    if (
      !trimmedTitle ||
      !category ||
      !trimmedLocation ||
      !trimmedPickupAddress ||
      !normalizedContactPhone ||
      !pickupStart ||
      !pickupEnd
    ) {
      setError('Please fill in all required fields.')
      return
    }

    if (!isValidCategory(category)) {
      setError('Please select a valid food category.')
      return
    }

    if (trimmedTitle.length < 2) {
      setError('Food name must be at least 2 characters.')
      return
    }

    if (trimmedTitle.length > 100) {
      setError('Food name must be 100 characters or less.')
      return
    }

    if (foodSafetyAssessment.severity === 'high') {
      setError(
        `Food safety check failed (${foodSafetyAssessment.warnings.join('; ')}). Please only share fresh, unspoiled food.`
      )
      return
    }

    if (trimmedDescription.length > 1000) {
      setError('Description must be 1000 characters or less.')
      return
    }

    if (trimmedQuantity.length > 100) {
      setError('Quantity must be 100 characters or less.')
      return
    }

    if (trimmedLocation.length < 2) {
      setError('Please enter a valid pickup area.')
      return
    }

    if (trimmedLocation.length > 200) {
      setError('Pickup area must be 200 characters or less.')
      return
    }

    if (trimmedPickupAddress.length < 5 || trimmedPickupAddress.length > 300) {
      setError(
        'Enter a complete pickup address between 5 and 300 characters.'
      )
      return
    }

    if (trimmedPickupInstructions.length > 500) {
      setError('Pickup instructions must be 500 characters or less.')
      return
    }

    if (!isValidE164Phone(normalizedContactPhone)) {
      setError(
        'Enter a valid phone number with country code, for example +91 98765 43210.'
      )
      return
    }

    const startDate = new Date(pickupStart)
    const endDate = new Date(pickupEnd)
    const now = new Date()

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setError('Please enter valid pickup dates and times.')
      return
    }

    if (startDate.getTime() < now.getTime() - START_GRACE_MS) {
      setError('Pickup start time cannot be in the past.')
      return
    }

    if (endDate <= startDate || endDate <= now) {
      setError('Pickup end time must be in the future and after the start time.')
      return
    }

    setLoading(true)
    let uploadedPhotoPath: string | null = null

    try {
      const approximateCoordinates = await geocodeLocation(trimmedLocation)
      if (!approximateCoordinates) {
        setError(
          'We could not find that pickup area. Enter a broad area such as "Gomti Nagar, Lucknow".'
        )
        return
      }

      let photoUrl: string | null = null

      if (photo) {
        const preparedPhoto = await getPreparedPhoto(photo)
        const fileName = `${userId}/${crypto.randomUUID()}.${preparedPhoto.extension}`

        const { error: uploadError } = await supabase.storage
          .from('listing-photos')
          .upload(fileName, preparedPhoto.blob, {
            contentType: preparedPhoto.contentType,
            upsert: false,
          })

        if (uploadError) {
          if (import.meta.env.DEV) {
            console.error('Photo upload error:', uploadError)
          }
          setError('Photo upload failed. Please try again.')
          return
        }

        uploadedPhotoPath = fileName

        const { data: publicUrlData } = supabase.storage
          .from('listing-photos')
          .getPublicUrl(fileName)

        photoUrl = publicUrlData.publicUrl
      }

      const { data, error: insertError } = await supabase.rpc(
        'create_listing_with_pickup_details',
        {
          p_title: trimmedTitle,
          p_description: trimmedDescription || null,
          p_category: category,
          p_quantity: trimmedQuantity || null,
          p_photo_url: photoUrl,
          p_location_text: trimmedLocation,
          p_approx_latitude: approximateCoordinates.latitude,
          p_approx_longitude: approximateCoordinates.longitude,
          p_pickup_window_start: startDate.toISOString(),
          p_pickup_window_end: endDate.toISOString(),
          p_pickup_address: trimmedPickupAddress,
          p_pickup_latitude: null,
          p_pickup_longitude: null,
          p_contact_phone: normalizedContactPhone,
          p_pickup_instructions: trimmedPickupInstructions || null,
        }
      )

      if (insertError) {
        if (import.meta.env.DEV) {
          console.error('Listing creation error:', insertError)
        }
        await cleanupUploadedPhoto(uploadedPhotoPath)
        setError('Unable to create the food listing. Please try again.')
        return
      }

      if (!data) {
        await cleanupUploadedPhoto(uploadedPhotoPath)
        setError(
          'The listing could not be confirmed. Please refresh and check My Listings before trying again.'
        )
        return
      }

      let finalListing = data

      // Attach optional dietary & safety metadata when provided (requires 20261125000300 migration).
      if (dietaryType || storageType || allergens.length > 0) {
        const { data: safetyData, error: safetyError } = await supabase.rpc(
          'set_listing_safety_metadata',
          {
            p_listing_id: data.id,
            p_dietary_type: dietaryType || null,
            p_allergens: allergens,
            p_storage_type: storageType || null,
          }
        )
        if (!safetyError && safetyData) {
          finalListing = safetyData
        }
      }

      onCreated(finalListing)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Unexpected listing creation error:', err)
      }
      await cleanupUploadedPhoto(uploadedPhotoPath)
      setError(
        err instanceof Error && err.message.includes('image')
          ? err.message
          : 'Something went wrong while posting the food. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  const minDateTimeLocal = toLocalDateTimeInputValue(new Date())
  const fieldClass =
    'w-full rounded-xl border border-slate-300 bg-white/90 px-4 py-3 text-slate-900 placeholder-slate-400 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-500/20 disabled:bg-slate-100 dark:border-emerald-500/25 dark:bg-[#0b1511]/85 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-emerald-400 dark:disabled:bg-slate-900'

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Post Surplus Food
        </h2>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          Help someone nearby rescue food instead of wasting it.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="fr-surface-3d rounded-2xl border border-slate-200/80 p-6 sm:p-8 dark:border-emerald-500/20"
      >
        <div className="space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/95 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/60 dark:text-red-300"
            >
              <div className="flex items-start justify-between gap-3">
                <p>⚠️ {error}</p>

                <button
                  type="button"
                  onClick={() => setError('')}
                  className="font-bold text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-200"
                  aria-label="Dismiss error"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {publicPiiWarnings.length > 0 && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50/95 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <p className="font-semibold">
                🛡️ Privacy check: Public fields may contain{' '}
                {publicPiiWarnings.join(', ')}.
              </p>
              <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                Keep exact addresses and phone numbers inside the private blue
                section below so only the successful claimant can view them.
              </p>
            </div>
          )}

          {foodSafetyAssessment.severity !== 'none' && (
            <div
              role={foodSafetyAssessment.severity === 'high' ? 'alert' : 'status'}
              className={`rounded-xl border p-4 text-sm ${
                foodSafetyAssessment.severity === 'high'
                  ? 'border-red-200 bg-red-50/95 text-red-800 dark:border-red-500/35 dark:bg-red-950/60 dark:text-red-200'
                  : 'border-amber-200 bg-amber-50/95 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-200'
              }`}
            >
              <p className="font-semibold">
                {foodSafetyAssessment.severity === 'high'
                  ? '🚨 Food safety check: This listing cannot be posted'
                  : '🥗 Food safety reminder'}
              </p>
              <p className="mt-1 text-xs">
                {foodSafetyAssessment.warnings.join(' · ')}
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="listing-title"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Food name *
            </label>

            <input
              id="listing-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Vegetable Biryani"
              maxLength={100}
              disabled={loading}
              className={fieldClass}
              required
            />

            <p className="mt-1 text-right text-xs text-slate-400 dark:text-slate-500">
              {title.length}/100
            </p>
          </div>

          <div>
            <label
              htmlFor="listing-category"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Food category *
            </label>

            <select
              id="listing-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={loading}
              className={fieldClass}
              required
            >
              <option value="">Select a category</option>
              {FOOD_CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            {suggestedCategory && (
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>Suggested:</span>
                <button
                  type="button"
                  onClick={() => setCategory(suggestedCategory)}
                  className="rounded-full border border-green-200 bg-green-50 px-3 py-1 font-semibold text-green-700 hover:bg-green-100 dark:border-emerald-500/30 dark:bg-emerald-950/70 dark:text-emerald-300 dark:hover:bg-emerald-900"
                >
                  Apply {formatCategoryLabel(suggestedCategory)}
                </button>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="listing-description"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Description
            </label>

            <textarea
              id="listing-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the food, dietary info, or allergens..."
              rows={3}
              maxLength={1000}
              disabled={loading}
              className={fieldClass}
            />

            <p className="mt-1 text-right text-xs text-slate-400 dark:text-slate-500">
              {description.length}/1000
            </p>
          </div>

          <div>
            <label
              htmlFor="listing-quantity"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Quantity
            </label>

            <input
              id="listing-quantity"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="e.g. Serves 8-10"
              maxLength={100}
              disabled={loading}
              className={fieldClass}
            />

            <p className="mt-1 text-right text-xs text-slate-400 dark:text-slate-500">
              {quantity.length}/100
            </p>
          </div>

          <div>
            <label
              htmlFor="listing-area"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Pickup area *
            </label>

            <input
              id="listing-area"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Gomti Nagar, Lucknow"
              maxLength={200}
              disabled={loading}
              aria-describedby="listing-area-help"
              className={fieldClass}
              required
            />

            <p className="mt-1 text-right text-xs text-slate-400 dark:text-slate-500">
              {location.length}/200
            </p>

            <p
              id="listing-area-help"
              className="mt-1 text-xs text-slate-400 dark:text-slate-400"
            >
              Only this broad area is visible before a claim. Exact pickup
              details stay private.
            </p>
          </div>

          <div className="rounded-xl border border-blue-100 bg-blue-50/90 p-4 dark:border-sky-500/25 dark:bg-sky-950/45">
            <label
              htmlFor="listing-pickup-address"
              className="mb-2 block text-sm font-semibold text-blue-900 dark:text-sky-200"
            >
              Exact pickup address *
            </label>
            <input
              id="listing-pickup-address"
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              placeholder="House / shop / restaurant address and landmark"
              maxLength={300}
              disabled={loading}
              aria-describedby="listing-pickup-address-help"
              className="w-full rounded-xl border border-blue-200 bg-white px-4 py-3 text-slate-900 placeholder-slate-400 outline-none focus:border-blue-600 disabled:bg-slate-100 dark:border-sky-500/30 dark:bg-[#091318]/90 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-sky-400 dark:disabled:bg-slate-900"
              required
            />
            <p
              id="listing-pickup-address-help"
              className="mt-2 text-xs text-blue-800 dark:text-sky-300"
            >
              Private: only you and the person who successfully claims this food
              can view this address. Google Maps receives it only when an
              authorized user opens directions.
            </p>

            <label
              htmlFor="listing-pickup-instructions"
              className="mb-2 mt-4 block text-sm font-semibold text-blue-900 dark:text-sky-200"
            >
              Pickup instructions (optional)
            </label>
            <textarea
              id="listing-pickup-instructions"
              value={pickupInstructions}
              onChange={(e) => setPickupInstructions(e.target.value)}
              placeholder="e.g. Ask for the manager at the side entrance."
              rows={2}
              maxLength={500}
              disabled={loading}
              className="w-full rounded-xl border border-blue-200 bg-white px-4 py-3 text-slate-900 placeholder-slate-400 outline-none focus:border-blue-600 disabled:bg-slate-100 dark:border-sky-500/30 dark:bg-[#091318]/90 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-sky-400 dark:disabled:bg-slate-900"
            />
            <p className="mt-1 text-right text-xs text-blue-700 dark:text-sky-400">
              {pickupInstructions.length}/500
            </p>

            <label
              htmlFor="donor-contact-phone"
              className="mb-2 mt-4 block text-sm font-semibold text-blue-900 dark:text-sky-200"
            >
              Contact phone number *
            </label>
            <input
              id="donor-contact-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+91 98765 43210"
              maxLength={25}
              disabled={loading}
              className="w-full rounded-xl border border-blue-200 bg-white px-4 py-3 text-slate-900 placeholder-slate-400 outline-none focus:border-blue-600 disabled:bg-slate-100 dark:border-sky-500/30 dark:bg-[#091318]/90 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-sky-400 dark:disabled:bg-slate-900"
              aria-describedby="donor-contact-phone-help"
              required
            />
            <p
              id="donor-contact-phone-help"
              className="mt-2 text-xs text-blue-800 dark:text-sky-300"
            >
              Include your country code. Only you and the person who
              successfully claims this food can see this number. Other users
              cannot access it.
            </p>
          </div>

          <div>
            <label
              htmlFor="listing-photo"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Food photo
            </label>

            <input
              id="listing-photo"
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handlePhotoChange(e)}
              disabled={loading}
              className="w-full rounded-xl border border-slate-300 bg-white/90 px-4 py-3 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-green-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-green-700 hover:file:bg-green-100 disabled:bg-slate-100 dark:border-emerald-500/25 dark:bg-[#0b1511]/85 dark:text-slate-200 dark:file:bg-emerald-950 dark:file:text-emerald-300 dark:disabled:bg-slate-900"
            />

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              JPG, PNG or WebP · Maximum 5 MB (compressed &amp; EXIF metadata
              stripped automatically)
            </p>

            {photo && photoPreviewUrl && (
              <div className="mt-3 space-y-2 rounded-xl border border-green-200 bg-green-50/90 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/55">
                <div className="flex flex-wrap items-center gap-4">
                  <img
                    src={photoPreviewUrl}
                    alt="Selected food preview"
                    className="h-16 w-16 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-green-800 dark:text-emerald-200">
                      ✓ {photo.name}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => void handleAiAutofill()}
                        disabled={aiLoading || loading}
                        className="rounded-lg border border-green-300 bg-white px-2.5 py-1 text-xs font-semibold text-green-700 hover:bg-green-100 disabled:opacity-50 dark:border-emerald-500/35 dark:bg-emerald-900/70 dark:text-emerald-200 dark:hover:bg-emerald-800"
                      >
                        {aiLoading
                          ? 'Analyzing photo...'
                          : '✨ Auto-fill from photo'}
                      </button>

                      <button
                        type="button"
                        onClick={clearPhotoSelection}
                        disabled={loading || aiLoading}
                        className="text-xs font-semibold text-red-600 underline hover:text-red-800 disabled:opacity-50 dark:text-red-400 dark:hover:text-red-200"
                      >
                        Remove photo
                      </button>
                    </div>
                  </div>
                </div>

                {photoQualityIssues.length > 0 && (
                  <p
                    className="text-xs text-amber-800 dark:text-amber-300"
                    role="status"
                  >
                    📷 Photo tip: {photoQualityIssues.join(' ')}
                  </p>
                )}

                {aiNotice && (
                  <p
                    className="text-xs text-green-900 dark:text-emerald-200"
                    role="status"
                  >
                    {aiNotice}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/85 p-4 dark:border-emerald-500/20 dark:bg-[#0a1410]/70">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              🥗 Dietary &amp; Food Safety Info (optional)
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="listing-dietary"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Dietary Type
                </label>
                <select
                  id="listing-dietary"
                  value={dietaryType}
                  onChange={(e) =>
                    setDietaryType(e.target.value as DietaryType | '')
                  }
                  disabled={loading}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-green-600 dark:border-emerald-500/25 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-400"
                >
                  <option value="">Not specified</option>
                  {DIETARY_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="listing-storage"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Storage Condition
                </label>
                <select
                  id="listing-storage"
                  value={storageType}
                  onChange={(e) =>
                    setStorageType(e.target.value as StorageType | '')
                  }
                  disabled={loading}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-green-600 dark:border-emerald-500/25 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-400"
                >
                  <option value="">Not specified</option>
                  {STORAGE_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Contains common allergens
              </p>
              <div className="flex flex-wrap gap-2">
                {COMMON_ALLERGENS.map((allergen) => {
                  const selected = allergens.includes(allergen)
                  return (
                    <button
                      key={allergen}
                      type="button"
                      onClick={() => toggleAllergen(allergen)}
                      aria-pressed={selected}
                      disabled={loading}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        selected
                          ? 'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/80 dark:text-amber-200'
                          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-emerald-500/20 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {selected ? `✓ ${allergen}` : allergen}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label
                htmlFor="listing-pickup-start"
                className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Pickup starts *
              </label>

              <input
                id="listing-pickup-start"
                type="datetime-local"
                min={minDateTimeLocal}
                value={pickupStart}
                onChange={(e) => setPickupStart(e.target.value)}
                disabled={loading}
                className={fieldClass}
                required
              />
            </div>

            <div>
              <label
                htmlFor="listing-pickup-end"
                className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Pickup ends *
              </label>

              <input
                id="listing-pickup-end"
                type="datetime-local"
                min={pickupStart || minDateTimeLocal}
                value={pickupEnd}
                onChange={(e) => setPickupEnd(e.target.value)}
                disabled={loading}
                className={fieldClass}
                required
              />
            </div>
          </div>
        </div>

        <div className="mt-7 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-500/25 dark:bg-emerald-950/60 dark:text-slate-200 dark:hover:bg-emerald-900/70"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={loading}
            className="fr-btn-3d flex-1 rounded-xl bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {loading ? 'Finding location & posting...' : 'Post Food'}
          </button>
        </div>
      </form>
    </div>
  )
}
