import type { Avatar, ClothingItem, Outfit, OutfitItemPlacement } from './types'

const BASE = import.meta.env.VITE_API_URL ?? ''

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export function imageUrlFor(url: string | undefined): string {
  if (!url) return ''
  if (url.startsWith('data:') || url.startsWith('http')) return url
  return BASE ? `${BASE.replace(/\/$/, '')}${url}` : url
}

// --- clothes ---
export async function getClothes(): Promise<ClothingItem[]> {
  return request<ClothingItem[]>('/api/clothes')
}

export async function createClothing(
  payload: Omit<ClothingItem, 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<ClothingItem> {
  const now = new Date().toISOString()
  return request<ClothingItem>('/api/clothes', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      id: payload.id ?? undefined,
      createdAt: now,
      updatedAt: now,
    }),
  })
}

export async function updateClothing(
  id: string,
  payload: Partial<Omit<ClothingItem, 'id' | 'createdAt' | 'updatedAt'>>,
): Promise<ClothingItem> {
  return request<ClothingItem>(`/api/clothes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deleteClothing(id: string): Promise<void> {
  return request(`/api/clothes/${id}`, { method: 'DELETE' })
}

// --- avatars ---
export async function getAvatars(): Promise<Avatar[]> {
  return request<Avatar[]>('/api/avatars')
}

export async function createAvatar(payload: {
  id?: string
  name?: string
  imageUrl: string
}): Promise<Avatar> {
  const now = new Date().toISOString()
  return request<Avatar>('/api/avatars', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      createdAt: now,
      updatedAt: now,
    }),
  })
}

export async function deleteAvatar(id: string): Promise<void> {
  return request(`/api/avatars/${id}`, { method: 'DELETE' })
}

// --- outfits ---
export async function getOutfits(): Promise<Outfit[]> {
  return request<Outfit[]>('/api/outfits')
}

export async function createOutfit(payload: {
  id?: string
  name: string
  description?: string
  thumbnailUrl?: string
  avatarId?: string
  items: OutfitItemPlacement[]
}): Promise<Outfit> {
  const now = new Date().toISOString()
  return request<Outfit>('/api/outfits', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      id: payload.id ?? undefined,
      createdAt: now,
      updatedAt: now,
    }),
  })
}

export async function updateOutfit(
  id: string,
  payload: Partial<Omit<Outfit, 'id' | 'createdAt' | 'updatedAt'>>,
): Promise<Outfit> {
  return request<Outfit>(`/api/outfits/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deleteOutfit(id: string): Promise<void> {
  return request(`/api/outfits/${id}`, { method: 'DELETE' })
}
