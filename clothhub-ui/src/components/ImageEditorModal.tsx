import { useEffect, useRef, useState } from 'react'

type Tool = 'none' | 'erase' | 'crop' | 'magic'

interface ImageEditorModalProps {
  isOpen: boolean
  source: string | null
  onConfirm: (editedDataUrl: string) => void
  onCancel: () => void
}

interface Point {
  x: number
  y: number
}

interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

export function ImageEditorModal({ isOpen, source, onConfirm, onCancel }: ImageEditorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [tool, setTool] = useState<Tool>('erase')
  const [brushSize, setBrushSize] = useState(18)
  const [tolerance, setTolerance] = useState(30)

  const [workingWidth, setWorkingWidth] = useState(0)
  const [workingHeight, setWorkingHeight] = useState(0)
  const [imageData, setImageData] = useState<ImageData | null>(null)
  const [undoStack, setUndoStack] = useState<ImageData[]>([])

  const isDrawingRef = useRef(false)
  const lastPointRef = useRef<Point | null>(null)
  const [hoverPoint, setHoverPoint] = useState<Point | null>(null)

  const [cropRect, setCropRect] = useState<CropRect | null>(null)
  const [isCropping, setIsCropping] = useState(false)
  const cropStartRef = useRef<Point | null>(null)

  // 加载源图片到 canvas
  useEffect(() => {
    if (!isOpen || !source || !canvasRef.current) return

    const img = new Image()
    img.onload = () => {
      const maxSize = 800
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const w = Math.max(1, Math.round(img.width * scale))
      const h = Math.max(1, Math.round(img.height * scale))

      const canvas = canvasRef.current
      if (!canvas) return
      canvas.width = w
      canvas.height = h

      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      const data = ctx.getImageData(0, 0, w, h)

      setWorkingWidth(w)
      setWorkingHeight(h)
      setImageData(data)
      setUndoStack([])
      setCropRect(null)
      setTool('erase')
    }
    img.crossOrigin = 'anonymous'
    img.src = source
  }, [isOpen, source])

  // 将当前 imageData 渲染到 canvas
  useEffect(() => {
    if (!canvasRef.current || !imageData) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = workingWidth
    canvas.height = workingHeight
    ctx.putImageData(imageData, 0, 0)
  }, [imageData, workingWidth, workingHeight])

  function pushUndoSnapshot() {
    if (!imageData) return
    const copy = new ImageData(
      new Uint8ClampedArray(imageData.data),
      imageData.width,
      imageData.height,
    )
    setUndoStack((prev) => {
      const next = [...prev, copy]
      if (next.length > 8) next.shift()
      return next
    })
  }

  function handleUndo() {
    setUndoStack((prev) => {
      if (!imageData || prev.length === 0) return prev
      const last = prev[prev.length - 1]
      // 恢复上一个快照时，同时恢复画布尺寸，保证撤销裁剪后画面大小也回到之前状态
      setWorkingWidth(last.width)
      setWorkingHeight(last.height)
      setImageData(
        new ImageData(
          new Uint8ClampedArray(last.data),
          last.width,
          last.height,
        ),
      )
      return prev.slice(0, prev.length - 1)
    })
  }

  function getCanvasPoint(evt: React.MouseEvent<HTMLElement, MouseEvent>): Point | null {
    if (!canvasRef.current) return null
    const rect = canvasRef.current.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    let x = ((evt.clientX - rect.left) / rect.width) * workingWidth
    let y = ((evt.clientY - rect.top) / rect.height) * workingHeight
    if (Number.isNaN(x) || Number.isNaN(y)) return null
    if (x < 0) x = 0
    if (x > workingWidth) x = workingWidth
    if (y < 0) y = 0
    if (y > workingHeight) y = workingHeight
    return { x, y }
  }

  function eraseAtPoint(baseData: ImageData, p: Point, radius: number) {
    const { width, height, data } = baseData
    const r2 = radius * radius
    const cx = Math.round(p.x)
    const cy = Math.round(p.y)
    const x0 = Math.max(0, cx - radius)
    const x1 = Math.min(width - 1, cx + radius)
    const y0 = Math.max(0, cy - radius)
    const y1 = Math.min(height - 1, cy + radius)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx
        const dy = y - cy
        if (dx * dx + dy * dy <= r2) {
          const idx = (y * width + x) * 4
          data[idx + 3] = 0
        }
      }
    }
  }

  function handleCanvasMouseDown(
    evt: React.MouseEvent<HTMLElement, MouseEvent>,
  ) {
    if (!imageData) return
    const p = getCanvasPoint(evt)
    if (!p) return

    if (tool === 'erase') {
      pushUndoSnapshot()
      isDrawingRef.current = true
      lastPointRef.current = p
      const working = new ImageData(
        new Uint8ClampedArray(imageData.data),
        imageData.width,
        imageData.height,
      )
      eraseAtPoint(working, p, brushSize)
      setImageData(working)
    } else if (tool === 'crop') {
      isDrawingRef.current = true
      cropStartRef.current = p
      setCropRect({ x: p.x, y: p.y, w: 0, h: 0 })
    } else if (tool === 'magic') {
      pushUndoSnapshot()
      applyMagicWand(p)
    }
  }

  function handleCanvasMouseMove(
    evt: React.MouseEvent<HTMLElement, MouseEvent>,
  ) {
    const p = getCanvasPoint(evt)
    if (tool === 'erase' && p) {
      setHoverPoint(p)
    } else if (tool === 'erase') {
      setHoverPoint(null)
    }
    if (!imageData || !isDrawingRef.current || !p) return

    if (tool === 'erase') {
      const last = lastPointRef.current
      const working = new ImageData(
        new Uint8ClampedArray(imageData.data),
        imageData.width,
        imageData.height,
      )
      if (last) {
        const steps = Math.max(
          Math.abs(p.x - last.x),
          Math.abs(p.y - last.y),
        )
        for (let i = 0; i <= steps; i++) {
          const t = steps === 0 ? 0 : i / steps
          const x = last.x + (p.x - last.x) * t
          const y = last.y + (p.y - last.y) * t
          eraseAtPoint(working, { x, y }, brushSize)
        }
      } else {
        eraseAtPoint(working, p, brushSize)
      }
      lastPointRef.current = p
      setImageData(working)
    } else if (tool === 'crop') {
      const start = cropStartRef.current
      if (!start) return
      const x = Math.min(start.x, p.x)
      const y = Math.min(start.y, p.y)
      const w = Math.abs(p.x - start.x)
      const h = Math.abs(p.y - start.y)
      setCropRect({ x, y, w, h })
    }
  }

  function handleCanvasMouseUp() {
    isDrawingRef.current = false
    lastPointRef.current = null
    cropStartRef.current = null
    setHoverPoint(null)
  }

  function applyCrop() {
    if (!imageData || !cropRect) return
    const { x, y, w, h } = cropRect
    if (w < 4 || h < 4) return
    const sx = Math.max(0, Math.floor(x))
    const sy = Math.max(0, Math.floor(y))
    const sw = Math.min(imageData.width - sx, Math.floor(w))
    const sh = Math.min(imageData.height - sy, Math.floor(h))
    const canvas = document.createElement('canvas')
    canvas.width = sw
    canvas.height = sh
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.putImageData(imageData, -sx, -sy)
    const cropped = ctx.getImageData(0, 0, sw, sh)
    pushUndoSnapshot()
    setImageData(cropped)
    setWorkingWidth(sw)
    setWorkingHeight(sh)
    setCropRect(null)
    setIsCropping(false)
  }

  function applyMagicWand(p: Point) {
    if (!imageData) return
    const { width, height, data } = imageData
    const x0 = Math.round(p.x)
    const y0 = Math.round(p.y)
    if (x0 < 0 || x0 >= width || y0 < 0 || y0 >= height) return
    const startIdx = (y0 * width + x0) * 4
    const sr = data[startIdx]
    const sg = data[startIdx + 1]
    const sb = data[startIdx + 2]

    const tol = tolerance
    const tol2 = tol * tol * 3

    const visited = new Uint8Array(width * height)
    const queue = new Uint32Array(width * height)
    let qHead = 0
    let qTail = 0

    queue[qTail++] = y0 * width + x0
    visited[y0 * width + x0] = 1

    const maxPixels = width * height
    let count = 0

    while (qHead < qTail && count < maxPixels) {
      const idx1d = queue[qHead++]
      count++
      const x = idx1d % width
      const y = Math.floor(idx1d / width)
      const di = idx1d * 4
      const r = data[di]
      const g = data[di + 1]
      const b = data[di + 2]

      const dr = r - sr
      const dg = g - sg
      const db = b - sb
      const dist2 = dr * dr + dg * dg + db * db
      if (dist2 <= tol2) {
        data[di + 3] = 0
        const neighbors = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ]
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue
          const nIdx1d = ny * width + nx
          if (!visited[nIdx1d]) {
            visited[nIdx1d] = 1
            queue[qTail++] = nIdx1d
          }
        }
      }
    }

    setImageData(
      new ImageData(
        new Uint8ClampedArray(data),
        width,
        height,
      ),
    )
  }

  function handleConfirm() {
    if (!canvasRef.current || !imageData) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.putImageData(imageData, 0, 0)
    const url = canvas.toDataURL('image/png')
    onConfirm(url)
  }

  if (!isOpen || !source) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15,23,42,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onCancel}
    >
      <div
        style={{
          width: 'min(960px, 100vw - 32px)',
          maxHeight: 'min(640px, 100vh - 32px)',
          backgroundColor: '#fff',
          borderRadius: 16,
          padding: 16,
          boxShadow: '0 20px 60px rgba(15,23,42,0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 4,
          }}
        >
          <div style={{ fontWeight: 600 }}>编辑图片（可裁剪/擦除背景/按颜色清除）</div>
          <button type="button" onClick={onCancel}>
            关闭
          </button>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0,1.6fr) minmax(260px, 0.9fr)',
            gap: 12,
            minHeight: 0,
            flex: 1,
          }}
        >
          <div
            style={{
              borderRadius: 12,
              border: '1px solid rgba(148,163,184,0.6)',
              padding: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background:
                'linear-gradient(45deg, #f9fafb 25%, #e5e7eb 25%, #e5e7eb 50%, #f9fafb 50%, #f9fafb 75%, #e5e7eb 75%, #e5e7eb 100%)',
              backgroundSize: '18px 18px',
              overflow: 'auto',
            }}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
          >
            <div
              style={{
                position: 'relative',
                display: 'inline-block',
                maxWidth: '100%',
                maxHeight: '100%',
              }}
            >
              <canvas
                ref={canvasRef}
                style={{
                  display: 'block',
                  maxWidth: '100%',
                  maxHeight: '100%',
                  imageRendering: 'crisp-edges',
                  cursor: tool === 'erase' ? 'none' : tool === 'crop' ? 'crosshair' : 'pointer',
                }}
              />
              {tool === 'erase' && hoverPoint && workingWidth > 0 && workingHeight > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${(hoverPoint.x / workingWidth) * 100}%`,
                    top: `${(hoverPoint.y / workingHeight) * 100}%`,
                    width: `${(brushSize * 2 / workingWidth) * 100}%`,
                    height: `${(brushSize * 2 / workingHeight) * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    borderRadius: '999px',
                    border: '1px solid rgba(234,179,8,0.9)',
                    boxSizing: 'border-box',
                    pointerEvents: 'none',
                  }}
                />
              )}
              {tool === 'crop' && cropRect && workingWidth > 0 && workingHeight > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${(cropRect.x / workingWidth) * 100}%`,
                    top: `${(cropRect.y / workingHeight) * 100}%`,
                    width: `${(cropRect.w / workingWidth) * 100}%`,
                    height: `${(cropRect.h / workingHeight) * 100}%`,
                    borderRadius: 4,
                    border: '2px dashed rgba(59,130,246,0.9)',
                    backgroundColor: 'rgba(59,130,246,0.12)',
                    pointerEvents: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              )}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              fontSize: 13,
            }}
          >
            <div style={{ fontWeight: 500 }}>工具</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setTool('erase')
                  setIsCropping(false)
                  setHoverPoint(null)
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  border: '1px solid transparent',
                  backgroundColor: tool === 'erase' ? '#4f46e5' : '#eef2ff',
                  color: tool === 'erase' ? '#fff' : '#4338ca',
                  fontSize: 12,
                }}
              >
                橡皮擦
              </button>
              <button
                type="button"
                onClick={() => {
                  setTool('crop')
                  setIsCropping(true)
                  setHoverPoint(null)
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  border: '1px solid transparent',
                  backgroundColor: tool === 'crop' ? '#4f46e5' : '#eef2ff',
                  color: tool === 'crop' ? '#fff' : '#4338ca',
                  fontSize: 12,
                }}
              >
                裁剪
              </button>
              <button
                type="button"
                onClick={() => {
                  setTool('magic')
                  setIsCropping(false)
                  setHoverPoint(null)
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  border: '1px solid transparent',
                  backgroundColor: tool === 'magic' ? '#4f46e5' : '#eef2ff',
                  color: tool === 'magic' ? '#fff' : '#4338ca',
                  fontSize: 12,
                }}
              >
                点击清除色块
              </button>
            </div>

            {tool === 'erase' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>橡皮擦大小</span>
                <input
                  type="range"
                  min={4}
                  max={40}
                  value={brushSize}
                  onChange={(e) => setBrushSize(parseInt(e.target.value, 10) || 8)}
                  style={{ flex: 1 }}
                />
                <span>{brushSize.toString()}</span>
              </label>
            )}

            {tool === 'magic' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>颜色容差</span>
                <input
                  type="range"
                  min={5}
                  max={80}
                  value={tolerance}
                  onChange={(e) => setTolerance(parseInt(e.target.value, 10) || 30)}
                  style={{ flex: 1 }}
                />
                <span>{tolerance}</span>
              </label>
            )}

            {tool === 'crop' && (
              <div style={{ fontSize: 12, color: '#4b5563' }}>
                在图片上拖拽绘制裁剪区域，点击下方「应用裁剪」按钮生效。
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <button type="button" onClick={handleUndo} disabled={undoStack.length === 0}>
                撤销
              </button>
              <button
                type="button"
                onClick={applyCrop}
                disabled={tool !== 'crop' || !cropRect}
              >
                应用裁剪
              </button>
            </div>

            <div
              style={{
                marginTop: 'auto',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
              }}
            >
              <button type="button" onClick={onCancel}>
                放弃编辑
              </button>
              <button type="button" onClick={handleConfirm}>
                使用这张图
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

