import './App.css'
import { useEffect, useRef, useState } from 'react'
import type { DragEvent, MouseEvent } from 'react'
import type { Avatar, ClothingItem, ClothingCategory, Season, Outfit, OutfitItemPlacement } from './types'
import { ClothingForm } from './components/ClothingForm'
import { ClothingList } from './components/ClothingList'
import { loadCanvasDraft, saveCanvasDraft } from './storage'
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
  imageUrlFor,
} from './api'

type Page = 'CLOTHES' | 'OUTFIT_CANVAS' | 'OUTFITS'

function createId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function App() {
  const [page, setPage] = useState<Page>('CLOTHES')
  const [clothes, setClothes] = useState<ClothingItem[]>([])
  const [outfits, setOutfits] = useState<Outfit[]>([])
  const [avatars, setAvatars] = useState<Avatar[]>([])
  const [editing, setEditing] = useState<ClothingItem | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [filterCategory, setFilterCategory] = useState<ClothingCategory | 'ALL'>('ALL')
  const [filterSeason, setFilterSeason] = useState<Season | 'ALL'>('ALL')
  const [keyword, setKeyword] = useState('')

  // outfit canvas state
  const [currentOutfitItems, setCurrentOutfitItems] = useState<OutfitItemPlacement[]>([])
  const [currentOutfitId, setCurrentOutfitId] = useState<string | null>(null)
  const [currentAvatarId, setCurrentAvatarId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const avatarInputRef = useRef<HTMLInputElement | null>(null)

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
        const [loadedClothes, loadedOutfits, loadedAvatars] = await Promise.all([
          getClothes(),
          getOutfits(),
          getAvatars(),
        ])
        if (cancelled) return
        setClothes(loadedClothes)
        setOutfits(loadedOutfits)
        setAvatars(loadedAvatars)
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
    payload: Omit<ClothingItem, 'id' | 'createdAt' | 'updatedAt'>,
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
    // 在人物画布中间附近生成一个默认摆放
    const placement: OutfitItemPlacement = {
      clothingItemId: item.id,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotation: 0,
      zIndex: currentOutfitItems.length + 1,
    }
    setCurrentOutfitItems((prev) => [...prev, placement])
    setSelectedIndex(currentOutfitItems.length)
    setPage('OUTFIT_CANVAS')
  }

  function handleCanvasDrop(e: DragEvent<HTMLDivElement>) {
    const id = e.dataTransfer.getData('text/plain')
    const item = clothes.find((c) => c.id === id)
    if (!item) return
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
    setCurrentOutfitItems((prev) => [...prev, placement])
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
      prev.map((p, index) =>
        index.toString() === draggingId ? { ...p, x, y } : p,
      ),
    )
  }

  function handleCanvasMouseUp() {
    setDraggingId(null)
  }

  function handleCanvasBackgroundClick() {
    setSelectedIndex(null)
  }

  function updateSelectedItem(patch: Partial<OutfitItemPlacement>) {
    setCurrentOutfitItems((prev) => {
      if (selectedIndex == null || selectedIndex < 0 || selectedIndex >= prev.length) {
        return prev
      }
      return prev.map((item, index) =>
        index === selectedIndex ? { ...item, ...patch } : item,
      )
    })
  }

  function bringSelectedToFront() {
    setCurrentOutfitItems((prev) => {
      if (selectedIndex == null || selectedIndex < 0 || selectedIndex >= prev.length) {
        return prev
      }
      const maxZ = prev.reduce((max, it) => (it.zIndex > max ? it.zIndex : max), 0)
      return prev.map((item, index) =>
        index === selectedIndex ? { ...item, zIndex: maxZ + 1 } : item,
      )
    })
  }

  async function handleSaveOutfit() {
    const name = window.prompt('请输入套装名称', '新套装')
    if (!name) return
    try {
      if (currentOutfitId) {
        const updated = await updateOutfit(currentOutfitId, {
          name,
          items: currentOutfitItems,
          avatarId: currentAvatarId ?? undefined,
        })
        setOutfits((prev) =>
          prev.map((o) => (o.id === currentOutfitId ? updated : o)),
        )
      } else {
        const outfit = await createOutfit({
          id: createId(),
          name,
          description: '',
          avatarId: currentAvatarId ?? undefined,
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
    setPage('OUTFIT_CANVAS')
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
        </nav>
      </header>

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
                items={clothes}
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
                  {clothes.map((it) => (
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
                  {clothes.length === 0 && (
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
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        const reader = new FileReader()
                        reader.onload = async () => {
                          if (typeof reader.result !== 'string') return
                          try {
                            const avatar = await createAvatar({
                              name: file.name,
                              imageUrl: reader.result,
                            })
                            setAvatars((prev) => [avatar, ...prev])
                            setCurrentAvatarId(avatar.id)
                          } catch (err) {
                            alert(err instanceof Error ? err.message : '上传头像失败')
                          }
                          (e.target as HTMLInputElement).value = ''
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
                <div style={{ display: 'flex', gap: 12, alignItems: 'stretch', marginTop: 8 }}>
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
                      {currentOutfitItems.map((p, index) => {
                        const item = clothes.find((c) => c.id === p.clothingItemId)
                        if (!item || !item.imageUrl) return null
                        return (
                          <img
                            key={index}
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
                                selectedIndex === index
                                  ? '0 0 0 2px rgba(234, 179, 8, 0.9)'
                                  : undefined,
                              borderRadius: '12px',
                            }}
                            onMouseDown={(ev) => {
                              ev.stopPropagation()
                              setDraggingId(index.toString())
                              setSelectedIndex(index)
                            }}
                            onClick={(ev) => {
                              ev.stopPropagation()
                              setSelectedIndex(index)
                            }}
                          />
                        )
                      })}
                    </div>
                  </div>
                  <div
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
                      <button type="button" onClick={handleSaveOutfit} disabled={currentOutfitItems.length === 0}>
                        保存为套装
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentOutfitId(null)
                          setCurrentOutfitItems([])
                          setSelectedIndex(null)
                        }}
                      >
                        清空画布
                      </button>
                    </div>
                    {selectedIndex != null && currentOutfitItems[selectedIndex] && (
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
                              value={currentOutfitItems[selectedIndex].scale}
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
                              value={currentOutfitItems[selectedIndex].rotation}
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
                            <button
                              type="button"
                              className="danger"
                              style={{ whiteSpace: 'nowrap' }}
                              onClick={() => {
                                if (selectedIndex == null) return
                                setCurrentOutfitItems((prev) =>
                                  prev.filter((_, idx) => idx !== selectedIndex),
                                )
                                setSelectedIndex(null)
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
            <div className="grid">
              {outfits.map((o) => (
                <div key={o.id} className="card-item">
                  <div className="card-main">
                    <div className="card-title">{o.name}</div>
                    <div className="card-meta">
                      <span>{new Date(o.updatedAt).toLocaleString()}</span>
                      <span>{o.items.length} 件单品</span>
                    </div>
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
              {outfits.length === 0 && <div className="empty">尚未保存任何套装</div>}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
