import type { ClothingItem, ClothingCategory, Season } from '../types'
import { imageUrlFor } from '../api'
import { categoryLabels, seasonLabels, storageStatusLabels } from '../labels'

interface ClothingListProps {
  items: ClothingItem[]
  onEdit: (item: ClothingItem) => void
  onDelete: (item: ClothingItem) => void
  filterCategory: ClothingCategory | 'ALL'
  onFilterCategoryChange: (cat: ClothingCategory | 'ALL') => void
  filterSeason: Season | 'ALL'
  onFilterSeasonChange: (s: Season | 'ALL') => void
  keyword: string
  onKeywordChange: (kw: string) => void
}

const categoryOptions: { value: ClothingCategory | 'ALL'; label: string }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'TOP', label: '上衣' },
  { value: 'BOTTOM', label: '裤子' },
  { value: 'SHOES', label: '鞋子' },
  { value: 'HAT', label: '帽子' },
]

const seasonOptions: { value: Season | 'ALL'; label: string }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'SPRING', label: '春' },
  { value: 'SUMMER', label: '夏' },
  { value: 'AUTUMN', label: '秋' },
  { value: 'WINTER', label: '冬' },
]

function isCategoryFilter(value: string): value is ClothingCategory | 'ALL' {
  return categoryOptions.some((option) => option.value === value)
}

function isSeasonFilter(value: string): value is Season | 'ALL' {
  return seasonOptions.some((option) => option.value === value)
}

export function ClothingList({
  items,
  onEdit,
  onDelete,
  filterCategory,
  onFilterCategoryChange,
  filterSeason,
  onFilterSeasonChange,
  keyword,
  onKeywordChange,
}: ClothingListProps) {
  const normalizedKeyword = keyword.trim().toLowerCase()
  const filtered = items.filter((it) => {
    if (filterCategory !== 'ALL' && it.category !== filterCategory) return false
    if (filterSeason !== 'ALL' && !it.seasons.includes(filterSeason)) return false
    if (normalizedKeyword) {
      const text = `${it.name} ${it.color ?? ''} ${it.styleTags.join(' ')} ${it.notes ?? ''}`.toLowerCase()
      if (!text.includes(normalizedKeyword)) return false
    }
    return true
  })

  return (
    <div className="panel">
      <h2>衣物列表</h2>
      <div className="filters">
        <select
          value={filterCategory}
          onChange={(e) => {
            if (isCategoryFilter(e.target.value)) onFilterCategoryChange(e.target.value)
          }}
        >
          {categoryOptions.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={filterSeason}
          onChange={(e) => {
            if (isSeasonFilter(e.target.value)) onFilterSeasonChange(e.target.value)
          }}
        >
          {seasonOptions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <input
          placeholder="搜索名称 / 颜色 / 标签 / 备注"
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
        />
      </div>
      <div className="grid">
        {filtered.map((it) => (
          <div key={it.id} className="card-item">
            {it.imageUrl && (
              <img src={imageUrlFor(it.imageUrl)} alt={it.name} className="card-thumb" />
            )}
            <div className="card-main">
              <div className="card-title">{it.name}</div>
              <div className="card-meta">
                <span>{categoryLabels[it.category]}</span>
                <span>{storageStatusLabels[it.storageStatus]}</span>
                <span>已穿 {it.wearCount} 次</span>
                {it.color && <span>{it.color}</span>}
                {it.seasons.length > 0 && (
                    <span>{it.seasons.map((season) => seasonLabels[season]).join('/')}</span>
                )}
              </div>
              {it.styleTags.length > 0 && (
                <div className="tags">
                  {it.styleTags.map((t) => (
                    <span key={t} className="tag">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {it.notes && <div className="card-notes">{it.notes}</div>}
              {it.storageLocation && <div className="card-notes">位置：{it.storageLocation}</div>}
            </div>
            <div className="card-actions">
              <button type="button" onClick={() => onEdit(it)}>
                编辑
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  if (window.confirm(`确定删除「${it.name}」吗？`)) onDelete(it)
                }}
              >
                删除
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="empty">暂无符合条件的衣物</div>}
      </div>
    </div>
  )
}
