import './App.css'
import { useEffect, useRef, useState } from 'react'
import type { DragEvent, MouseEvent } from 'react'
import type { Avatar, ClothingItem, ClothingCategory, FamilyMember, Season, Outfit, OutfitItemPlacement } from './types'
import { ClothingForm } from './components/ClothingForm'
import { ClothingList } from './components/ClothingList'
import { ImageEditorModal } from './components/ImageEditorModal'
import { loadCanvasDraft, saveCanvasDraft } from './storage'
import { downloadDataUrl, renderOutfitImage } from './canvas-export'
import {
  getClothes,
  getOutfits,
  getAvatars,
  createClothing,
  updateClothing,
  deleteClothing,
  createAvatar,
  createOutfit,
  updateOutfit,
  deleteOutfit,
  getClothingImpact,
  markClothingWorn,
  createMember,
  deleteMember,
  getMembers,
  updateMember,
  imageUrlFor,
} from './api'

type Page = 'CLOTHES' | 'OUTFIT_CANVAS' | 'OUTFITS' | 'MEMBERS'

function createId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function App() {
  const [page, setPage] = useState<Page>('CLOTHES')
  const [clothes, setClothes] = useState<ClothingItem[]>([])
  const [outfits, setOutfits] = useState<Outfit[]>([])
  const [avatars, setAvatars] = useState<Avatar[]>([])
  const [members, setMembers] = useState<FamilyMember[]>([])
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null)
  const [editing, setEditing] = useState<ClothingItem | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [filterCategory, setFilterCategory] = useState<ClothingCategory | 'ALL'>('ALL')
  const [filterSeason, setFilterSeason] = useState<Season | 'ALL'>('ALL')
  const [keyword, setKeyword] = useState('')
  const [outfitKeyword, setOutfitKeyword] = useState('')
  const [outfitSort, setOutfitSort] = useState<'UPDATED_DESC' | 'NAME_ASC' | 'ITEMS_DESC'>('UPDATED_DESC')
  const [recommendSeason, setRecommendSeason] = useState<Season>('AUTUMN')

  // outfit canvas state
  const [currentOutfitItems, setCurrentOutfitItems] = useState<OutfitItemPlacement[]>([])
  const [currentOutfitId, setCurrentOutfitId] = useState<string | null>(null)
  const [currentAvatarId, setCurrentAvatarId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [selectedClothingItemId, setSelectedClothingItemId] = useState<string | null>(null)
  const [canvasHistory, setCanvasHistory] = useState<OutfitItemPlacement[][]>([])
  const [canvasRedo, setCanvasRedo] = useState<OutfitItemPlacement[][]>([])
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const avatarInputRef = useRef<HTMLInputElement | null>(null)
  const [avatarEditorSource, setAvatarEditorSource] = useState<string | null>(null)
  const [avatarFileName, setAvatarFileName] = useState('头像')

  useEffect(() => {
    const handleWindowMouseUp = () => {
      if (!draggingId) return
      setDraggingId(null)
    }
    window.addEventListener('mouseup', handleWindowMouseUp)
    return () => {
      window.removeEventListener('mouseup', handleWindowMouseUp)
    }
  }, [draggingId])

  useEffect(() => {
    let cancelled = false
    async function loadInitialData() {
      try {
        const [loadedClothes, loadedOutfits, loadedAvatars, loadedMembers] = await Promise.all([
          getClothes(),
          getOutfits(),
          getAvatars(),
          getMembers(),
        ])
        if (cancelled) return
        setClothes(loadedClothes)
        setOutfits(loadedOutfits)
        setAvatars(loadedAvatars)
        setMembers(loadedMembers)
        setCurrentMemberId((previous) => previous && loadedMembers.some((member) => member.id === previous)
          ? previous
          : loadedMembers[0]?.id ?? null)
        const draft = loadCanvasDraft()
        if (draft) {
          const validItemIds = new Set(loadedClothes.map((c) => c.id))
          const validAvatarIds = new Set(loadedAvatars.map((a) => a.id))
          const validOutfitIds = new Set(loadedOutfits.map((o) => o.id))
          setCurrentOutfitItems(draft.currentOutfitItems.filter((p) => validItemIds.has(p.clothingItemId)))
          setCurrentAvatarId(draft.currentAvatarId && validAvatarIds.has(draft.currentAvatarId) ? draft.currentAvatarId : null)
          setCurrentOutfitId(draft.currentOutfitId && validOutfitIds.has(draft.currentOutfitId) ? draft.currentOutfitId : null)
        }
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : '加载失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadInitialData()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    saveCanvasDraft({
      currentAvatarId,
      currentOutfitId,
      currentOutfitItems,
    })
  }, [currentAvatarId, currentOutfitId, currentOutfitItems])

  async function handleCreateOrUpdate(
    payload: Omit<ClothingItem, 'id' | 'createdAt' | 'updatedAt' | 'wearCount' | 'lastWornAt'>,
  ) {
    try {
      if (editing) {
        const updated = await updateClothing(editing.id, payload)
        setClothes((prev) =>
          prev.map((it) => (it.id === editing.id ? updated : it)),
        )
      } else {
        const item = await createClothing({
          id: createId(),
          ...payload,
        })
        setClothes((prev) => [item, ...prev])
      }
      setEditing(null)
      setShowForm(false)
    } catch (e) {
      alert(e instanceof Error ? e.message : '保存失败')
    }
  }

  async function handleDelete(item: ClothingItem) {
    try {
      const { affectedOutfitCount } = await getClothingImpact(item.id)
      if (
        affectedOutfitCount > 0
        && !window.confirm(`「${item.name}」已被 ${affectedOutfitCount} 个套装使用。删除后会从这些套装中移除，确定继续吗？`)
      ) return
      await deleteClothing(item.id, affectedOutfitCount > 0)
      setClothes((prev) => prev.filter((it) => it.id !== item.id))
      setCurrentOutfitItems((prev) => prev.filter((p) => p.clothingItemId !== item.id))
      setOutfits((prev) =>
        prev.map((o) => ({
          ...o,
          items: o.items.filter((p) => p.clothingItemId !== item.id),
        })),
      )
    } catch (e) {
      alert(e instanceof Error ? e.message : '删除失败')
    }
  }

  function handleAddToCanvasFromList(item: ClothingItem) {
    const alreadyPlaced = currentOutfitItems.some((placement) => placement.clothingItemId === item.id)
    if (alreadyPlaced) {
      setSelectedClothingItemId(item.id)
      setPage('OUTFIT_CANVAS')
      return
    }
    // 在人物画布中间附近生成一个默认摆放
    const placement: OutfitItemPlacement = {
      clothingItemId: item.id,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotation: 0,
      zIndex: currentOutfitItems.length + 1,
    }
    replaceCanvasItems((prev) => [...prev, placement])
    setSelectedClothingItemId(item.id)
    setPage('OUTFIT_CANVAS')
  }

  function handleCanvasDrop(e: DragEvent<HTMLDivElement>) {
    const id = e.dataTransfer.getData('text/plain')
    const item = clothes.find((c) => c.id === id)
    if (!item) return
    if (currentOutfitItems.some((placement) => placement.clothingItemId === id)) {
      setSelectedClothingItemId(id)
      return
    }
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    const placement: OutfitItemPlacement = {
      clothingItemId: id,
      x,
      y,
      scale: 1,
      rotation: 0,
      zIndex: currentOutfitItems.length + 1,
    }
    replaceCanvasItems((prev) => [...prev, placement])
    setSelectedClothingItemId(id)
  }

  function handleCanvasMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (!draggingId) return
    if ((e.buttons & 1) !== 1) {
      setDraggingId(null)
      return
    }
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    setCurrentOutfitItems((prev) =>
      prev.map((p) =>
        p.clothingItemId === draggingId ? { ...p, x, y } : p,
      ),
    )
  }

  function replaceCanvasItems(updater: (items: OutfitItemPlacement[]) => OutfitItemPlacement[]) {
    setCurrentOutfitItems((previous) => {
      const next = updater(previous)
      if (next !== previous) {
        setCanvasHistory((history) => [...history, previous].slice(-30))
        setCanvasRedo([])
      }
      return next
    })
  }

  function recordCanvasSnapshot() {
    setCanvasHistory((history) => [...history, currentOutfitItems].slice(-30))
    setCanvasRedo([])
  }

  function undoCanvasChange() {
    setCanvasHistory((history) => {
      const previous = history.at(-1)
      if (!previous) return history
      setCanvasRedo((redo) => [...redo, currentOutfitItems].slice(-30))
      setCurrentOutfitItems(previous)
      setSelectedClothingItemId(null)
      return history.slice(0, -1)
    })
  }

  function redoCanvasChange() {
    setCanvasRedo((redo) => {
      const next = redo.at(-1)
      if (!next) return redo
      setCanvasHistory((history) => [...history, currentOutfitItems].slice(-30))
      setCurrentOutfitItems(next)
      setSelectedClothingItemId(null)
      return redo.slice(0, -1)
    })
  }

  function handleCanvasMouseUp() {
    setDraggingId(null)
  }

  function handleCanvasBackgroundClick() {
    setSelectedClothingItemId(null)
  }

  function updateSelectedItem(patch: Partial<OutfitItemPlacement>) {
    replaceCanvasItems((prev) => {
      if (!selectedClothingItemId) {
        return prev
      }
      return prev.map((item) =>
        item.clothingItemId === selectedClothingItemId ? { ...item, ...patch } : item,
      )
    })
  }

  function bringSelectedToFront() {
    replaceCanvasItems((prev) => {
      if (!selectedClothingItemId) {
        return prev
      }
      const maxZ = prev.reduce((max, it) => (it.zIndex > max ? it.zIndex : max), 0)
      return prev.map((item) =>
        item.clothingItemId === selectedClothingItemId ? { ...item, zIndex: maxZ + 1 } : item,
      )
    })
  }

  function moveSelectedLayer(direction: -1 | 1) {
    if (!selectedClothingItemId) return
    replaceCanvasItems((items) => {
      const ordered = [...items].sort((a, b) => a.zIndex - b.zIndex)
      const currentIndex = ordered.findIndex((item) => item.clothingItemId === selectedClothingItemId)
      const targetIndex = currentIndex + direction
      if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) return items
      const current = ordered[currentIndex]
      const target = ordered[targetIndex]
      return items.map((item) => {
        if (item.clothingItemId === current.clothingItemId) return { ...item, zIndex: target.zIndex }
        if (item.clothingItemId === target.clothingItemId) return { ...item, zIndex: current.zIndex }
        return item
      })
    })
  }

  function sendSelectedToBack() {
    if (!selectedClothingItemId) return
    replaceCanvasItems((items) => {
      const minZ = items.reduce((minimum, item) => Math.min(minimum, item.zIndex), 0)
      return items.map((item) => item.clothingItemId === selectedClothingItemId ? { ...item, zIndex: minZ - 1 } : item)
    })
  }

  async function handleSaveOutfit(saveAsNew = false) {
    const existing = currentOutfitId ? outfits.find((outfit) => outfit.id === currentOutfitId) : undefined
    const name = window.prompt('请输入套装名称', saveAsNew || !existing ? '新套装' : existing.name)
    if (!name) return
    const description = window.prompt('套装说明（可留空）', saveAsNew || !existing ? '' : existing.description ?? '')
    if (description === null) return
    const tagsInput = window.prompt('套装标签（用空格、逗号或分号分隔）', saveAsNew || !existing ? '' : existing.tags.join(' '))
    if (tagsInput === null) return
    const tags = tagsInput.split(/[ ,;，；]/).map((tag) => tag.trim()).filter(Boolean)
    try {
      const thumbnailUrl = await renderOutfitImage(
        currentAvatarId ? avatars.find((avatar) => avatar.id === currentAvatarId) : undefined,
        currentOutfitItems,
        clothes,
      )
      if (currentOutfitId && !saveAsNew) {
        const updated = await updateOutfit(currentOutfitId, {
          name,
          description,
          tags,
          thumbnailUrl,
          items: currentOutfitItems,
          avatarId: currentAvatarId ?? undefined,
          memberId: currentMemberId ?? undefined,
        })
        setOutfits((prev) =>
          prev.map((o) => (o.id === currentOutfitId ? updated : o)),
        )
      } else {
        const outfit = await createOutfit({
          id: createId(),
          name,
          description,
          tags,
          thumbnailUrl,
          avatarId: currentAvatarId ?? undefined,
          memberId: currentMemberId ?? undefined,
          items: currentOutfitItems,
        })
        setOutfits((prev) => [outfit, ...prev])
        setCurrentOutfitId(outfit.id)
      }
      setPage('OUTFITS')
    } catch (e) {
      alert(e instanceof Error ? e.message : '保存套装失败')
    }
  }

  function handleLoadOutfit(o: Outfit) {
    setCurrentOutfitId(o.id)
    setCurrentOutfitItems(o.items)
    setCurrentAvatarId(o.avatarId ?? null)
    setCurrentMemberId(o.memberId ?? null)
    setPage('OUTFIT_CANVAS')
  }

  async function handleExportOutfit() {
    try {
      const image = await renderOutfitImage(
        currentAvatarId ? avatars.find((avatar) => avatar.id === currentAvatarId) : undefined,
        currentOutfitItems,
        clothes,
      )
      downloadDataUrl(image, `clothhub-${new Date().toISOString().slice(0, 10)}.jpg`)
    } catch (error) {
      alert(error instanceof Error ? error.message : '导出套装图片失败')
    }
  }

  function handleRecommendOutfit() {
    if (currentOutfitItems.length > 0 && !window.confirm('这会替换当前画布。确定按季节和穿着频率生成一套候选穿搭吗？')) return
    const positions: Record<ClothingCategory, { x: number; y: number }> = {
      TOP: { x: 0.5, y: 0.42 },
      BOTTOM: { x: 0.5, y: 0.62 },
      SHOES: { x: 0.5, y: 0.83 },
      HAT: { x: 0.5, y: 0.23 },
    }
    const picks = (['TOP', 'BOTTOM', 'SHOES', 'HAT'] as ClothingCategory[])
      .map((category) => canvasClothes
        .filter((item) => item.category === category && (item.seasons.length === 0 || item.seasons.includes(recommendSeason)))
        .sort((left, right) => left.wearCount - right.wearCount || (left.lastWornAt ?? '').localeCompare(right.lastWornAt ?? ''))[0])
      .filter((item): item is ClothingItem => Boolean(item))
    if (picks.length === 0) {
      alert('没有找到当前成员在该季节可穿的衣物。')
      return
    }
    replaceCanvasItems(() => picks.map((item, index) => ({
      clothingItemId: item.id,
      ...positions[item.category],
      scale: 1,
      rotation: 0,
      zIndex: index + 1,
    })))
    setSelectedClothingItemId(picks[0].id)
  }

  async function handleMarkCurrentOutfitWorn() {
    try {
      const updated = await Promise.all(currentOutfitItems.map((placement) => markClothingWorn(placement.clothingItemId)))
      const byId = new Map(updated.map((item) => [item.id, item]))
      setClothes((previous) => previous.map((item) => byId.get(item.id) ?? item))
      alert('已记录本套穿着次数。')
    } catch (error) {
      alert(error instanceof Error ? error.message : '记录穿着失败')
    }
  }

  async function handleDeleteOutfit(o: Outfit) {
    if (!window.confirm(`确定删除套装「${o.name}」吗？`)) return
    try {
      await deleteOutfit(o.id)
      setOutfits((prev) => prev.filter((x) => x.id !== o.id))
      if (currentOutfitId === o.id) {
        setCurrentOutfitId(null)
        setCurrentOutfitItems([])
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : '删除套装失败')
    }
  }

  async function handleCreateMember() {
    const name = window.prompt('请输入家庭成员名称')?.trim()
    if (!name) return
    try {
      const member = await createMember({ name })
      setMembers((previous) => [...previous, member])
      setCurrentMemberId(member.id)
    } catch (error) {
      alert(error instanceof Error ? error.message : '新增家庭成员失败')
    }
  }

  async function handleEditMember(member: FamilyMember) {
    const name = window.prompt('修改家庭成员名称', member.name)?.trim()
    if (!name || name === member.name) return
    try {
      const updated = await updateMember(member.id, { name, avatarId: member.avatarId })
      setMembers((previous) => previous.map((item) => item.id === member.id ? updated : item))
    } catch (error) {
      alert(error instanceof Error ? error.message : '修改家庭成员失败')
    }
  }

  async function handleDeleteMember(member: FamilyMember) {
    if (!window.confirm(`确定删除家庭成员「${member.name}」吗？衣物和套装不会删除，但会变为未分配。`)) return
    try {
      await deleteMember(member.id)
      setMembers((previous) => previous.filter((item) => item.id !== member.id))
      if (currentMemberId === member.id) setCurrentMemberId(null)
      setClothes((previous) => previous.map((item) => item.memberId === member.id ? { ...item, memberId: undefined } : item))
      setOutfits((previous) => previous.map((item) => item.memberId === member.id ? { ...item, memberId: undefined } : item))
    } catch (error) {
      alert(error instanceof Error ? error.message : '删除家庭成员失败')
    }
  }

  const visibleClothes = currentMemberId
    ? clothes.filter((item) => item.memberId === currentMemberId)
    : clothes
  const canvasClothes = visibleClothes.filter((item) => item.storageStatus === 'ACTIVE')
  const visibleOutfits = currentMemberId
    ? outfits.filter((outfit) => outfit.memberId === currentMemberId)
    : outfits
  const filteredOutfits = [...visibleOutfits]
    .filter((outfit) => {
      const query = outfitKeyword.trim().toLowerCase()
      if (!query) return true
      return `${outfit.name} ${outfit.description ?? ''} ${outfit.tags.join(' ')}`.toLowerCase().includes(query)
    })
    .sort((left, right) => {
      if (outfitSort === 'NAME_ASC') return left.name.localeCompare(right.name, 'zh-CN')
      if (outfitSort === 'ITEMS_DESC') return right.items.length - left.items.length
      return right.updatedAt.localeCompare(left.updatedAt)
    })
  const selectedItem = selectedClothingItemId
    ? currentOutfitItems.find((item) => item.clothingItemId === selectedClothingItemId)
    : undefined

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="app-title">ClothHub 家庭衣橱 & 穿搭模拟</div>
        <nav className="app-nav">
          <button
            type="button"
            className={page === 'CLOTHES' ? 'nav-btn nav-btn-active' : 'nav-btn'}
            onClick={() => setPage('CLOTHES')}
          >
            衣物管理
          </button>
          <button
            type="button"
            className={page === 'OUTFIT_CANVAS' ? 'nav-btn nav-btn-active' : 'nav-btn'}
            onClick={() => setPage('OUTFIT_CANVAS')}
          >
            穿搭画布
          </button>
          <button
            type="button"
            className={page === 'OUTFITS' ? 'nav-btn nav-btn-active' : 'nav-btn'}
            onClick={() => setPage('OUTFITS')}
          >
            套装列表
          </button>
          <button
            type="button"
            className={page === 'MEMBERS' ? 'nav-btn nav-btn-active' : 'nav-btn'}
            onClick={() => setPage('MEMBERS')}
          >
            家庭成员
          </button>
          <select
            aria-label="当前家庭成员"
            value={currentMemberId ?? ''}
            onChange={(event) => {
              const memberId = event.target.value || null
              setCurrentMemberId(memberId)
              setCurrentAvatarId(members.find((member) => member.id === memberId)?.avatarId ?? null)
            }}
          >
            <option value="">全部成员</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>{member.name}</option>
            ))}
          </select>
        </nav>
      </header>

      <ImageEditorModal
        isOpen={avatarEditorSource !== null}
        source={avatarEditorSource}
        onConfirm={async (imageUrl) => {
          try {
            const avatar = await createAvatar({ name: avatarFileName, imageUrl })
            setAvatars((previous) => [avatar, ...previous])
            setCurrentAvatarId(avatar.id)
            if (currentMemberId) {
              const member = members.find((item) => item.id === currentMemberId)
              if (member) {
                const updated = await updateMember(member.id, { name: member.name, avatarId: avatar.id })
                setMembers((previous) => previous.map((item) => item.id === member.id ? updated : item))
              }
            }
          } catch (error) {
            alert(error instanceof Error ? error.message : '上传头像失败')
          } finally {
            setAvatarEditorSource(null)
            if (avatarInputRef.current) avatarInputRef.current.value = ''
          }
        }}
        onCancel={() => {
          setAvatarEditorSource(null)
          if (avatarInputRef.current) avatarInputRef.current.value = ''
        }}
      />

      <main className="app-main">
        {loading && (
          <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
            加载中…
          </div>
        )}
        {!loading && loadError && (
          <div className="panel" style={{ textAlign: 'center', padding: '2rem', color: 'crimson' }}>
            <p>{loadError}</p>
            <p style={{ fontSize: '0.9rem', marginTop: '0.5rem' }}>
              请确认后端服务已启动（如 npm run dev 在 clothhub-server 目录）。
            </p>
            <button type="button" onClick={() => window.location.reload()}>
              重试
            </button>
          </div>
        )}
        {!loading && !loadError && page === 'CLOTHES' && (
          <div className="layout-two-columns">
            <div className="left-column">
              <ClothingList
                items={visibleClothes}
                onEdit={(item) => {
                  setEditing(item)
                  setShowForm(true)
                }}
                onDelete={handleDelete}
                filterCategory={filterCategory}
                onFilterCategoryChange={setFilterCategory}
                filterSeason={filterSeason}
                onFilterSeasonChange={setFilterSeason}
                keyword={keyword}
                onKeywordChange={setKeyword}
              />
            </div>
            <div className="right-column">
              {showForm ? (
                <ClothingForm
                  key={editing?.id ?? 'new'}
                  initial={editing}
                  members={members}
                  defaultMemberId={currentMemberId}
                  onSubmit={handleCreateOrUpdate}
                  onCancel={() => {
                    setShowForm(false)
                    setEditing(null)
                  }}
                />
              ) : (
                <div className="panel">
                  <h2>新增衣物</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(null)
                      setShowForm(true)
                    }}
                  >
                    新增衣物
                  </button>
                  <p>在这里维护你的衣橱信息，并在穿搭画布中使用这些衣物进行搭配。</p>
                </div>
              )}
            </div>
          </div>
        )}

        {!loading && !loadError && page === 'OUTFIT_CANVAS' && (
          <div className="layout-two-columns layout-outfit">
            <div className="left-column">
              <div className="panel">
                <h2>可用衣物（拖拽到右侧人物区域）</h2>
                <div className="grid">
                  {canvasClothes.map((it) => (
                    <div
                      key={it.id}
                      className="card-item draggable-card"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', it.id)
                      }}
                      onClick={() => handleAddToCanvasFromList(it)}
                    >
                      {it.imageUrl && (
                        <img src={imageUrlFor(it.imageUrl)} alt={it.name} className="card-thumb" />
                      )}
                      <div className="card-main">
                        <div className="card-title">{it.name}</div>
                      </div>
                    </div>
                  ))}
                  {canvasClothes.length === 0 && (
                    <div className="empty">请先在“衣物管理”中添加衣物</div>
                  )}
                </div>
              </div>
            </div>
            <div className="right-column">
              <div className="panel">
                <h2>穿搭画布</h2>
                <div className="field">
                  <span>人物头像</span>
                  <div className="actions">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        const reader = new FileReader()
                        reader.onload = () => {
                          if (typeof reader.result !== 'string') return
                          setAvatarFileName(file.name)
                          setAvatarEditorSource(reader.result)
                        }
                        reader.readAsDataURL(file)
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        avatarInputRef.current?.click()
                      }}
                    >
                      上传头像
                    </button>
                    <select
                      value={currentAvatarId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setCurrentAvatarId(val || null)
                      }}
                    >
                      <option value="">无头像（使用默认占位）</option>
                      {avatars.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name || '未命名头像'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="outfit-editor" style={{ display: 'flex', gap: 12, alignItems: 'stretch', marginTop: 8 }}>
                  <div style={{ flex: '1 1 auto' }}>
                    <div
                      className="canvas"
                      ref={canvasRef}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleCanvasDrop}
                      onMouseMove={handleCanvasMouseMove}
                      onMouseUp={handleCanvasMouseUp}
                      onClick={handleCanvasBackgroundClick}
                    >
                      <div className="canvas-background">
                        {currentAvatarId && avatars.find((a) => a.id === currentAvatarId) ? (
                          <img
                            src={imageUrlFor(avatars.find((a) => a.id === currentAvatarId)!.imageUrl)}
                            alt="当前头像"
                            style={{
                              maxWidth: '26%',
                              maxHeight: '16%',
                              objectFit: 'contain',
                              borderRadius: '999px',
                              marginTop: '6%',
                            }}
                          />
                        ) : (
                          <div className="avatar-placeholder">人物头像</div>
                        )}
                      </div>
                      {currentOutfitItems.map((p) => {
                        const item = clothes.find((c) => c.id === p.clothingItemId)
                        if (!item || !item.imageUrl) return null
                        return (
                          <img
                            key={p.clothingItemId}
                            src={imageUrlFor(item.imageUrl)}
                            alt={item.name}
                            draggable={false}
                            onDragStart={(ev) => {
                              ev.preventDefault()
                            }}
                            style={{
                              position: 'absolute',
                              left: `${p.x * 100}%`,
                              top: `${p.y * 100}%`,
                              transform: `translate(-50%, -50%) scale(${p.scale}) rotate(${p.rotation}deg)`,
                              zIndex: p.zIndex,
                              cursor: 'move',
                              boxShadow:
                                selectedClothingItemId === p.clothingItemId
                                  ? '0 0 0 2px rgba(234, 179, 8, 0.9)'
                                  : undefined,
                              borderRadius: '12px',
                            }}
                            onMouseDown={(ev) => {
                              ev.stopPropagation()
                              recordCanvasSnapshot()
                              setDraggingId(p.clothingItemId)
                              setSelectedClothingItemId(p.clothingItemId)
                            }}
                            onClick={(ev) => {
                              ev.stopPropagation()
                              setSelectedClothingItemId(p.clothingItemId)
                            }}
                          />
                        )
                      })}
                    </div>
                  </div>
                  <div
                    className="outfit-controls"
                    style={{
                      width: 260,
                      flex: '0 0 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      fontSize: 12,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button type="button" onClick={undoCanvasChange} disabled={canvasHistory.length === 0}>撤销</button>
                      <button type="button" onClick={redoCanvasChange} disabled={canvasRedo.length === 0}>重做</button>
                      <button type="button" onClick={() => handleSaveOutfit()} disabled={currentOutfitItems.length === 0}>
                        {currentOutfitId ? '更新套装' : '保存为套装'}
                      </button>
                      {currentOutfitId && (
                        <button type="button" onClick={() => handleSaveOutfit(true)} disabled={currentOutfitItems.length === 0}>
                          另存为新套装
                        </button>
                      )}
                      <button type="button" onClick={handleExportOutfit} disabled={currentOutfitItems.length === 0}>导出图片</button>
                      <button type="button" onClick={handleMarkCurrentOutfitWorn} disabled={currentOutfitItems.length === 0}>记录今天穿了</button>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentOutfitId(null)
                          replaceCanvasItems(() => [])
                          setSelectedClothingItemId(null)
                        }}
                      >
                        清空画布
                      </button>
                    </div>
                    <div className="field" style={{ margin: 0 }}>
                      <span>按季节推荐</span>
                      <div className="actions">
                        <select value={recommendSeason} onChange={(event) => setRecommendSeason(event.target.value as Season)}>
                          <option value="SPRING">春</option>
                          <option value="SUMMER">夏</option>
                          <option value="AUTUMN">秋</option>
                          <option value="WINTER">冬</option>
                        </select>
                        <button type="button" onClick={handleRecommendOutfit}>生成候选</button>
                      </div>
                    </div>
                    {selectedItem && (
                      <div
                        style={{
                          padding: 8,
                          borderRadius: 12,
                          border: '1px solid rgba(148,163,184,0.6)',
                          background: 'rgba(249,250,251,0.9)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ fontWeight: 500 }}>选中衣物调整</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>缩放</span>
                            <input
                              type="range"
                              min={0.4}
                              max={2}
                              step={0.05}
                              value={selectedItem.scale}
                              onChange={(e) => updateSelectedItem({ scale: parseFloat(e.target.value) })}
                              style={{ flex: 1 }}
                            />
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>旋转</span>
                            <input
                              type="range"
                              min={-60}
                              max={60}
                              step={1}
                              value={selectedItem.rotation}
                              onChange={(e) => updateSelectedItem({ rotation: parseFloat(e.target.value) })}
                              style={{ flex: 1 }}
                            />
                          </label>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={bringSelectedToFront}
                              style={{ whiteSpace: 'nowrap' }}
                            >
                              置于最上层
                            </button>
                            <button type="button" onClick={() => moveSelectedLayer(1)} style={{ whiteSpace: 'nowrap' }}>上移一层</button>
                            <button type="button" onClick={() => moveSelectedLayer(-1)} style={{ whiteSpace: 'nowrap' }}>下移一层</button>
                            <button type="button" onClick={sendSelectedToBack} style={{ whiteSpace: 'nowrap' }}>置于最下层</button>
                            <button
                              type="button"
                              className="danger"
                              style={{ whiteSpace: 'nowrap' }}
                              onClick={() => {
                                if (!selectedClothingItemId) return
                                replaceCanvasItems((prev) =>
                                  prev.filter((item) => item.clothingItemId !== selectedClothingItemId),
                                )
                                setSelectedClothingItemId(null)
                              }}
                            >
                              删除当前衣物
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {!loading && !loadError && page === 'OUTFITS' && (
          <div className="panel">
            <h2>套装列表</h2>
            <div className="filters">
              <input
                placeholder="搜索套装名称、说明或标签"
                value={outfitKeyword}
                onChange={(event) => setOutfitKeyword(event.target.value)}
              />
              <select value={outfitSort} onChange={(event) => setOutfitSort(event.target.value as typeof outfitSort)}>
                <option value="UPDATED_DESC">按最近更新</option>
                <option value="NAME_ASC">按名称</option>
                <option value="ITEMS_DESC">按单品数量</option>
              </select>
            </div>
            <div className="grid">
              {filteredOutfits.map((o) => (
                <div key={o.id} className="card-item">
                  {o.thumbnailUrl && <img src={imageUrlFor(o.thumbnailUrl)} alt={`${o.name} 缩略图`} className="card-thumb" />}
                  <div className="card-main">
                    <div className="card-title">{o.name}</div>
                    <div className="card-meta">
                      <span>{new Date(o.updatedAt).toLocaleString()}</span>
                      <span>{o.items.length} 件单品</span>
                    </div>
                    {o.tags.length > 0 && <div className="tags">{o.tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}</div>}
                  </div>
                  <div className="card-actions">
                    <button type="button" onClick={() => handleLoadOutfit(o)}>
                      载入到画布
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => handleDeleteOutfit(o)}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
              {filteredOutfits.length === 0 && <div className="empty">尚未找到符合条件的套装</div>}
            </div>
          </div>
        )}

        {!loading && !loadError && page === 'MEMBERS' && (
          <div className="panel">
            <div className="actions" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>家庭成员</h2>
              <button type="button" onClick={handleCreateMember}>新增成员</button>
            </div>
            <p>衣物、套装和头像可归属到家庭成员。删除成员只会取消归属，不会删除衣物或套装。</p>
            <div className="grid">
              {members.map((member) => {
                const avatar = member.avatarId ? avatars.find((item) => item.id === member.avatarId) : undefined
                const clothingCount = clothes.filter((item) => item.memberId === member.id).length
                const outfitCount = outfits.filter((item) => item.memberId === member.id).length
                return (
                  <div key={member.id} className="card-item">
                    {avatar?.imageUrl && <img src={imageUrlFor(avatar.imageUrl)} alt={member.name} className="card-thumb" />}
                    <div className="card-main">
                      <div className="card-title">{member.name}</div>
                      <div className="card-meta"><span>{clothingCount} 件衣物</span><span>{outfitCount} 套方案</span></div>
                    </div>
                    <div className="card-actions">
                      <button type="button" onClick={() => setCurrentMemberId(member.id)}>查看衣橱</button>
                      <button type="button" onClick={() => handleEditMember(member)}>改名</button>
                      <button type="button" className="danger" onClick={() => handleDeleteMember(member)}>删除</button>
                    </div>
                  </div>
                )
              })}
              {members.length === 0 && <div className="empty">先新增家庭成员，再为衣物和套装分配归属。</div>}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
