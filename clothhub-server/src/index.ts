import { createApp, getUploadsAbsolutePath } from './app'
const PORT = process.env.PORT != null ? Number(process.env.PORT) : 3001
const app = createApp()

app.listen(PORT, () => {
  console.log(`ClothHub server running at http://localhost:${PORT}`)
  console.log(`Uploads served from ${getUploadsAbsolutePath()}`)
})
