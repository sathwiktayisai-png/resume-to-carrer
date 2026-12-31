const fs = require('node:fs')
const path = require('node:path')
const { randomBytes } = require('node:crypto')

function getServerConfig() {
  const port = Number.parseInt(process.env.PORT || '4000', 10)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port number')
  const storageMode = process.env.STORAGE_MODE || (process.env.MONGODB_URI ? 'mongo' : 'file')
  if (!['mongo', 'file'].includes(storageMode)) throw new Error('STORAGE_MODE must be "mongo" or "file"')
  if (storageMode === 'file' && process.env.NODE_ENV === 'production') {
    throw new Error('STORAGE_MODE=file is only available in development. Configure MongoDB for production.')
  }
  let jwtSecret = process.env.JWT_SECRET?.trim()
  if (!jwtSecret && process.env.NODE_ENV !== 'production') {
    const secretPath = path.join(__dirname, '..', 'data', '.jwt-secret')
    try {
      jwtSecret = fs.readFileSync(secretPath, 'utf8').trim()
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      fs.mkdirSync(path.dirname(secretPath), { recursive: true })
      jwtSecret = randomBytes(48).toString('base64url')
      try {
        fs.writeFileSync(secretPath, jwtSecret, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
      } catch (writeError) {
        if (writeError.code !== 'EEXIST') throw writeError
        jwtSecret = fs.readFileSync(secretPath, 'utf8').trim()
      }
    }
  }
  if (!jwtSecret) throw new Error('Missing required environment variable: JWT_SECRET')
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters long')
  if (process.env.NODE_ENV === 'production' && jwtSecret === 'replace-with-at-least-32-random-characters') {
    throw new Error('Set JWT_SECRET to a private random value before production')
  }
  if (storageMode === 'mongo' && !process.env.MONGODB_URI?.trim()) {
    throw new Error('MONGODB_URI is required when STORAGE_MODE=mongo')
  }

  return {
    port,
    frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, ''),
    apiBaseUrl: (process.env.API_BASE_URL || 'http://localhost:4000').replace(/\/+$/, ''),
    storageMode,
    mongoUri: process.env.MONGODB_URI?.trim() || '',
    dataFilePath: path.join(__dirname, '..', 'data', 'users.json'),
    jwtSecret,
    cookieSecure: process.env.NODE_ENV === 'production',
  }
}

module.exports = { getServerConfig }
