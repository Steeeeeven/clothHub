import fs from 'fs'
import path from 'path'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { closeDb } from './db'
import { deleteImage } from './image-storage'

const app = createApp()

afterAll(async () => {
  await closeDb()
})

describe('ClothHub API', () => {
  it('reports a healthy server without touching runtime data', async () => {
    const response = await request(app).get('/api/health')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ ok: true })
  })

  it('creates, loads, and deletes a clothing item', async () => {
    const payload = {
      id: 'shirt-test',
      name: '测试上衣',
      category: 'TOP',
      seasons: ['SPRING'],
      styleTags: ['休闲'],
    }

    const created = await request(app).post('/api/clothes').send(payload)
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject(payload)

    const listed = await request(app).get('/api/clothes')
    expect(listed.status).toBe(200)
    expect(listed.body).toHaveLength(1)
    expect(listed.body[0].id).toBe(payload.id)

    const deleted = await request(app).delete(`/api/clothes/${payload.id}`)
    expect(deleted.status).toBe(204)
  })

  it('creates and loads an outfit with its placements', async () => {
    await request(app).post('/api/clothes').send({
      id: 'trousers-test',
      name: '测试裤子',
      category: 'BOTTOM',
      seasons: [],
      styleTags: [],
    })

    const payload = {
      id: 'weekend-outfit',
      name: '周末穿搭',
      tags: ['休闲', '周末'],
      items: [{
        clothingItemId: 'trousers-test',
        x: 0.5,
        y: 0.6,
        scale: 1,
        rotation: 0,
        zIndex: 1,
      }],
    }

    const created = await request(app).post('/api/outfits').send(payload)
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject(payload)

    const listed = await request(app).get('/api/outfits')
    expect(listed.status).toBe(200)
    expect(listed.body).toHaveLength(1)
    expect(listed.body[0]).toMatchObject(payload)
  })

  it('rejects invalid input before it reaches the database', async () => {
    const response = await request(app).post('/api/clothes').send({
      name: '无效衣物',
      category: 'COAT',
      seasons: [],
      styleTags: [],
    })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('请求数据不合法')
  })

  it('rejects image data whose bytes do not match its declared format', async () => {
    const response = await request(app).post('/api/clothes').send({
      name: '伪造图片',
      category: 'TOP',
      seasons: [],
      styleTags: [],
      imageUrl: 'data:image/png;base64,AAAA',
    })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('图片内容与声明格式不一致')
  })

  it('stores valid images under the controlled uploads path and removes them with the item', async () => {
    const imageUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9TgAAAABJRU5ErkJggg=='
    const created = await request(app).post('/api/clothes').send({
      id: 'image-test',
      name: '有图片的衣物',
      category: 'TOP',
      seasons: [],
      styleTags: [],
      imageUrl,
    })

    expect(created.status).toBe(201)
    expect(created.body.imageUrl).toMatch(/^\/uploads\/clothes\/[A-Za-z0-9-]+\.png$/)
    await request(app).get(created.body.imageUrl).expect(200).expect('Content-Type', /image\/png/)
    await request(app).delete('/api/clothes/image-test').expect(204)
    await request(app).get(created.body.imageUrl).expect(404)
  })

  it('never resolves an image delete request outside the controlled upload directories', async () => {
    const dataDir = process.env.CLOTHHUB_DATA_DIR
    expect(dataDir).toBeTruthy()
    const sentinel = path.join(dataDir!, 'sentinel.txt')
    fs.writeFileSync(sentinel, 'must survive')

    await deleteImage('/uploads/clothes/../../sentinel.txt')

    expect(fs.readFileSync(sentinel, 'utf8')).toBe('must survive')
  })

  it('rolls back an outfit create when a placement references a missing clothing item', async () => {
    const response = await request(app).post('/api/outfits').send({
      id: 'invalid-outfit',
      name: '不应保存的套装',
      items: [{
        clothingItemId: 'missing-clothing',
        x: 0.5,
        y: 0.5,
        scale: 1,
        rotation: 0,
        zIndex: 1,
      }],
    })

    expect(response.status).toBe(409)
    const loaded = await request(app).get('/api/outfits/invalid-outfit')
    expect(loaded.status).toBe(404)
  })

  it('rolls back an outfit update when a replacement placement is invalid', async () => {
    const response = await request(app).put('/api/outfits/weekend-outfit').send({
      name: '不应覆盖的名称',
      items: [{
        clothingItemId: 'missing-clothing',
        x: 0.5,
        y: 0.5,
        scale: 1,
        rotation: 0,
        zIndex: 1,
      }],
    })

    expect(response.status).toBe(409)
    const loaded = await request(app).get('/api/outfits/weekend-outfit')
    expect(loaded.status).toBe(200)
    expect(loaded.body.name).toBe('周末穿搭')
    expect(loaded.body.items).toHaveLength(1)
    expect(loaded.body.items[0].clothingItemId).toBe('trousers-test')
  })

  it('requires explicit confirmation before deleting clothing used by outfits', async () => {
    const blocked = await request(app).delete('/api/clothes/trousers-test')
    expect(blocked.status).toBe(409)
    expect(blocked.body.details).toEqual({ affectedOutfitCount: 1 })

    const deleted = await request(app).delete('/api/clothes/trousers-test?confirmOutfitImpact=true')
    expect(deleted.status).toBe(204)
  })

  it('tracks family ownership and storage details without losing unassigned records when a member is removed', async () => {
    const member = await request(app).post('/api/members').send({ name: '小明' })
    expect(member.status).toBe(201)

    const clothing = await request(app).post('/api/clothes').send({
      id: 'stored-shirt',
      name: '换季衬衫',
      category: 'TOP',
      seasons: ['AUTUMN'],
      styleTags: [],
      memberId: member.body.id,
      storageStatus: 'STORED',
      storageLocation: '主卧衣柜 / 收纳箱 A',
    })
    expect(clothing.status).toBe(201)
    expect(clothing.body).toMatchObject({
      memberId: member.body.id,
      storageStatus: 'STORED',
      storageLocation: '主卧衣柜 / 收纳箱 A',
    })

    const outfit = await request(app).post('/api/outfits').send({
      id: 'member-outfit',
      name: '成员套装',
      memberId: member.body.id,
      items: [],
    })
    expect(outfit.status).toBe(201)

    await request(app).delete(`/api/members/${member.body.id}`).expect(204)
    const clothes = await request(app).get('/api/clothes')
    expect(clothes.body.find((item: { id: string }) => item.id === 'stored-shirt').memberId).toBeUndefined()
    const reloadedOutfit = await request(app).get('/api/outfits/member-outfit')
    expect(reloadedOutfit.body.memberId).toBeUndefined()
  })

  it('protects the whole service when basic access protection is configured', async () => {
    process.env.CLOTHHUB_BASIC_AUTH = 'family:long-test-password'
    await request(app).get('/api/health').expect(401)
    await request(app).get('/api/health').auth('family', 'long-test-password').expect(200)
    delete process.env.CLOTHHUB_BASIC_AUTH
  })

  it('records wear frequency only for clothes currently available to wear', async () => {
    await request(app).post('/api/clothes').send({
      id: 'wear-test',
      name: '常穿外套',
      category: 'TOP',
      seasons: ['AUTUMN'],
      styleTags: [],
    }).expect(201)

    const first = await request(app).post('/api/clothes/wear-test/wear')
    expect(first.status).toBe(200)
    expect(first.body.wearCount).toBe(1)
    expect(first.body.lastWornAt).toBeTruthy()

    const second = await request(app).post('/api/clothes/wear-test/wear')
    expect(second.status).toBe(200)
    expect(second.body.wearCount).toBe(2)

    const stored = await request(app).post('/api/clothes').send({
      id: 'stored-wear-test',
      name: '收纳外套',
      category: 'TOP',
      seasons: [],
      styleTags: [],
      storageStatus: 'STORED',
    }).expect(201)
    expect((await request(app).post(`/api/clothes/${stored.body.id}/wear`)).status).toBe(409)
  })
})
