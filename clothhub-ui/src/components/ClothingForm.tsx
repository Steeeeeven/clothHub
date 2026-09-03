import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import type { ClothingItem, ClothingCategory, ClothingStorageStatus, FamilyMember, Season } from '../types'
import { imageUrlFor } from '../api'
import { ImageEditorModal } from './ImageEditorModal'

interface ClothingFormProps {
  initial?: ClothingItem | null
  members: FamilyMember[]
  defaultMemberId?: string | null
  onSubmit: (item: Omit<ClothingItem, 'id' | 'createdAt' | 'updatedAt' | 'wearCount' | 'lastWornAt'>) => void
  onCancel: () => void
}

const allSeasons: { value: Season; label: string }[] = [
  { value: 'SPRING', label: '春' },
  { value: 'SUMMER', label: '夏' },
  { value: 'AUTUMN', label: '秋' },
  { value: 'WINTER', label: '冬' },
]

const categories: { value: ClothingCategory; label: string }[] = [
  { value: 'TOP', label: '上衣' },
  { value: 'BOTTOM', label: '裤子' },
  { value: 'SHOES', label: '鞋子' },
  { value: 'HAT', label: '帽子' },
]

interface FormState {
  name: string
  category: ClothingCategory
  color: string
  seasons: Season[]
  styleTagsText: string
  notes: string
  imageUrl?: string
  memberId: string
  storageStatus: ClothingStorageStatus
  storageLocation: string
}

const defaultState: FormState = {
  name: '',
  category: 'TOP',
  color: '',
  seasons: [],
  styleTagsText: '',
  notes: '',
  imageUrl: undefined,
  memberId: '',
  storageStatus: 'ACTIVE',
  storageLocation: '',
}

function getInitialState(initial: ClothingItem | null | undefined, defaultMemberId?: string | null): FormState {
  if (!initial) return { ...defaultState, memberId: defaultMemberId ?? '' }
  return {
    name: initial.name,
    category: initial.category,
    color: initial.color ?? '',
    seasons: initial.seasons,
    styleTagsText: initial.styleTags.join(' '),
    notes: initial.notes ?? '',
    imageUrl: initial.imageUrl,
    memberId: initial.memberId ?? '',
    storageStatus: initial.storageStatus,
    storageLocation: initial.storageLocation ?? '',
  }
}

export function ClothingForm({ initial, members, defaultMemberId, onSubmit, onCancel }: ClothingFormProps) {
  const [form, setForm] = useState<FormState>(() => getInitialState(initial, defaultMemberId))
  const [editorSource, setEditorSource] = useState<string | null>(null)
  const [isEditorOpen, setIsEditorOpen] = useState(false)

  function handleChange<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleSeasonToggle(season: Season) {
    setForm((prev) => {
      const exists = prev.seasons.includes(season)
      return {
        ...prev,
        seasons: exists ? prev.seasons.filter((s) => s !== season) : [...prev.seasons, season],
      }
    })
  }

  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditorSource(reader.result)
        setIsEditorOpen(true)
      }
    }
    reader.readAsDataURL(file)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return
    const styleTags = form.styleTagsText
      .split(/[ ,;]/)
      .map((t) => t.trim())
      .filter(Boolean)
    onSubmit({
      name: form.name.trim(),
      category: form.category,
      color: form.color.trim() || undefined,
      seasons: form.seasons,
      styleTags,
      notes: form.notes.trim() || undefined,
      imageUrl: form.imageUrl,
      memberId: form.memberId || undefined,
      storageStatus: form.storageStatus,
      storageLocation: form.storageLocation.trim() || undefined,
    })
  }

  return (
    <>
      <ImageEditorModal
        isOpen={isEditorOpen}
        source={editorSource}
        onConfirm={(editedUrl) => {
          setForm((prev) => ({ ...prev, imageUrl: editedUrl }))
          setIsEditorOpen(false)
        }}
        onCancel={() => {
          setIsEditorOpen(false)
        }}
      />
      <form className="panel" onSubmit={handleSubmit}>
      <h2>{initial ? '编辑衣物' : '新增衣物'}</h2>
      <label className="field">
        <span>名称</span>
        <input
          value={form.name}
          onChange={(e) => handleChange('name', e.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>类别</span>
        <select
          value={form.category}
          onChange={(e) => handleChange('category', e.target.value as ClothingCategory)}
        >
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>颜色</span>
        <input
          value={form.color}
          onChange={(e) => handleChange('color', e.target.value)}
          placeholder="如：白色、黑色"
        />
      </label>
      <div className="field">
        <span>季节</span>
        <div className="chips">
          {allSeasons.map((s) => (
            <button
              type="button"
              key={s.value}
              className={form.seasons.includes(s.value) ? 'chip chip-selected' : 'chip'}
              onClick={() => handleSeasonToggle(s.value)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>风格标签</span>
        <input
          value={form.styleTagsText}
          onChange={(e) => handleChange('styleTagsText', e.target.value)}
          placeholder="例如：休闲 正式 运动（空格分隔）"
        />
      </label>
      <label className="field">
        <span>备注</span>
        <textarea
          value={form.notes}
          onChange={(e) => handleChange('notes', e.target.value)}
          rows={3}
        />
      </label>
      <label className="field">
        <span>所属成员</span>
        <select value={form.memberId} onChange={(e) => handleChange('memberId', e.target.value)}>
          <option value="">未分配成员</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>{member.name}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>当前状态</span>
        <select
          value={form.storageStatus}
          onChange={(e) => handleChange('storageStatus', e.target.value as ClothingStorageStatus)}
        >
          <option value="ACTIVE">可穿</option>
          <option value="STORED">换季收纳</option>
          <option value="LAUNDRY">待清洗</option>
          <option value="REPAIR">待维修</option>
          <option value="RETIRED">已淘汰</option>
          <option value="DONATED">已捐赠</option>
        </select>
      </label>
      <label className="field">
        <span>收纳位置</span>
        <input
          value={form.storageLocation}
          onChange={(e) => handleChange('storageLocation', e.target.value)}
          placeholder="例如：主卧衣柜 / 收纳箱 A"
        />
      </label>
      <label className="field">
        <span>图片</span>
        <input type="file" accept="image/*" onChange={handleImageChange} />
        {form.imageUrl ? (
          <img src={imageUrlFor(form.imageUrl)} alt="预览" className="preview-image" />
        ) : (
          <small>可选，建议使用透明背景 PNG 或照片。</small>
        )}
      </label>
      <div className="actions">
        <button type="submit">{initial ? '保存' : '新增'}</button>
        <button type="button" onClick={onCancel}>
          取消
        </button>
      </div>
    </form>
    </>
  )
}
