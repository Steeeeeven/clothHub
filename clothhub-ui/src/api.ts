import type { Avatar, ClothingItem, FamilyMember, Outfit, OutfitItemPlacement } from './types'

const BASE = import.meta.env.VITE_API_URL ?? ''

export class ApiRequestError extends Error {
  readonly status: number
  readonly details: unknown

  constructor(
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message)
    this.status = status
    this.details = details
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    const payload = err as { error?: string; details?: unknown }
    throw new ApiRequestError(payload.error ?? `HTTP ${res.status}`, res.status, payload.details)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export function imageUrlFor(url: string | undefined): string {
  if (!url) return ''
  if (url.startsWith('data:') || url.startsWith('http')) return url
  return BASE ? `${BASE.replace(/\/$/, '')}${url}` : url
}

// --- family members ---
export async function getMembers(): Promise<FamilyMember[]> {
  return request<FamilyMember[]>('/api/members')
}

export async function createMember(payload: { name: string; avatarId?: string }): Promise<FamilyMember> {
  return request<FamilyMember>('/api/members', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateMember(
  id: string,
  payload: { name: string; avatarId?: string },
): Promise<FamilyMember> {
  return request<FamilyMember>(`/api/members/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deleteMember(id: string): Promise<void> {
  return request(`/api/members/${id}`, { method: 'DELETE' })
}

// --- clothes ---
export async function getClothes(): Promise<ClothingItem[]> {
  return request<ClothingItem[]>('/api/clothes')
}

export async function createClothing(
  payload: Omit<ClothingItem, 'createdAt' | 'updatedAt' | 'wearCount' | 'lastWornAt'> & { id?: string },
): Promise<ClothingItem> {
  return request<ClothingItem>('/api/clothes', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      id: payload.id ?? undefined,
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

export async function getClothingImpact(id: string): Promise<{ affectedOutfitCount: number }> {
  return request(`/api/clothes/${id}/impact`)
}

export async function deleteClothing(id: string, confirmOutfitImpact = false): Promise<void> {
  const suffix = confirmOutfitImpact ? '?confirmOutfitImpact=true' : ''
  return request(`/api/clothes/${id}${suffix}`, { method: 'DELETE' })
}

export async function markClothingWorn(id: string): Promise<ClothingItem> {
  return request<ClothingItem>(`/api/clothes/${id}/wear`, { method: 'POST' })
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
  return request<Avatar>('/api/avatars', {
    method: 'POST',
    body: JSON.stringify(payload),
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
  tags?: string[]
  avatarId?: string
  memberId?: string
  items: OutfitItemPlacement[]
}): Promise<Outfit> {
  return request<Outfit>('/api/outfits', {
    method: 'POST',
    body: JSON.stringify({ ...payload, id: payload.id ?? undefined }),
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
