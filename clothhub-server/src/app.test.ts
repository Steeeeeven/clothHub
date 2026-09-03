import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { closeDb } from './db'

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
})
