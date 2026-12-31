const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const UserModel = require('./User')

let storageMode = 'mongo'
let localFile = ''
let writeQueue = Promise.resolve()

function configureUserStore(config) {
  storageMode = config.storageMode
  localFile = config.dataFilePath
}

function defaults(input) {
  const now = new Date()
  const id = String(input._id || input.id || randomUUID())
  return {
    ...input,
    _id: id,
    id,
    name: input.name || '',
    email: (input.email || '').trim().toLowerCase(),
    profile: {
      name: '',
      title: '',
      location: '',
      bio: '',
      email: '',
      experience: '',
      interest: '',
      skills: '',
      portfolio: '',
      linkedin: '',
      photo: '',
      ...(input.profile || {}),
    },
    preferences: {
      opportunities: true,
      weeklyDigest: false,
      productNotes: true,
      profileVisibility: 'Just me',
      ...(input.preferences || {}),
    },
    skills: Array.isArray(input.skills) ? input.skills : [],
    roadmap: Array.isArray(input.roadmap) ? input.roadmap : [],
    savedJobs: Array.isArray(input.savedJobs) ? input.savedJobs : [],
    applications: Array.isArray(input.applications) ? input.applications : [],
    activity: Array.isArray(input.activity) ? input.activity.map((item) => ({ ...item, createdAt: new Date(item.createdAt) })) : [],
    createdAt: input.createdAt ? new Date(input.createdAt) : now,
    updatedAt: input.updatedAt ? new Date(input.updatedAt) : now,
  }
}

async function readUsers() {
  try {
    const data = await fs.readFile(localFile, 'utf8')
    if (!data.trim()) return []
    const parsed = JSON.parse(data)
    if (!Array.isArray(parsed.users)) throw new Error('Local user database has an invalid format.')
    return parsed.users.map((user) => {
      const restored = defaults(user)
      const data = restored.resume?.data
      if (data?.type === 'Buffer' && Array.isArray(data.data)) restored.resume.data = Buffer.from(data.data)
      else if (typeof data === 'string') restored.resume.data = Buffer.from(data, 'base64')
      return restored
    })
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

async function writeUsers(users) {
  await fs.mkdir(path.dirname(localFile), { recursive: true })
  const temporary = `${localFile}.${process.pid}.${randomUUID()}.tmp`
  await fs.writeFile(temporary, JSON.stringify({ users }), { encoding: 'utf8', flag: 'wx', mode: 0o600 })
  await fs.rename(temporary, localFile)
}

function serializeUser(user) {
  return {
    ...user,
    resume: user.resume ? {
      ...user.resume,
      data: user.resume.data ? Buffer.from(user.resume.data).toString('base64') : undefined,
    } : undefined,
  }
}

function queueWrite(operation) {
  const pending = writeQueue.then(operation)
  writeQueue = pending.catch(() => {})
  return pending
}

async function findById(id, { includeResumeData = false } = {}) {
  if (storageMode === 'mongo') {
    let query = UserModel.findById(id)
    if (includeResumeData) query = query.select('+resume.data')
    return query
  }
  const user = (await readUsers()).find((entry) => entry._id === String(id))
  if (!includeResumeData && user?.resume) delete user.resume.data
  return user || null
}

async function findByEmail(email, {
  includePasswordHash = false,
  includeVerificationCode = false,
  includeResetCode = false,
} = {}) {
  const normalized = email.trim().toLowerCase()
  if (storageMode === 'mongo') {
    let query = UserModel.findOne({ email: normalized })
    if (includePasswordHash) query = query.select('+passwordHash')
    if (includeVerificationCode) query = query.select('+verificationCodeHash +verificationCodeExpiresAt')
    if (includeResetCode) query = query.select('+resetCodeHash +resetCodeExpiresAt +resetTokenHash +resetExpiresAt')
    return query
  }
  const user = (await readUsers()).find((entry) => entry.email === normalized)
  return user || null
}

async function findGoogleUser(googleId, email) {
  const normalized = email.trim().toLowerCase()
  if (storageMode === 'mongo') {
    return UserModel.findOne({ $or: [{ googleId }, { email: normalized }] })
  }
  return (await readUsers()).find((entry) => entry.googleId === googleId || entry.email === normalized) || null
}

async function findByResetToken(tokenHash) {
  if (storageMode === 'mongo') {
    return UserModel.findOne({
      $or: [
        { resetTokenHash: tokenHash, resetExpiresAt: { $gt: new Date() } },
        { resetCodeHash: tokenHash, resetCodeExpiresAt: { $gt: new Date() } },
      ],
    }).select('+resetTokenHash +resetExpiresAt +resetCodeHash +resetCodeExpiresAt +passwordHash')
  }
  const user = (await readUsers()).find((entry) => {
    const resetTokenMatches = entry.resetTokenHash === tokenHash && entry.resetExpiresAt && new Date(entry.resetExpiresAt) > new Date()
    const resetCodeMatches = entry.resetCodeHash === tokenHash && entry.resetCodeExpiresAt && new Date(entry.resetCodeExpiresAt) > new Date()
    return resetTokenMatches || resetCodeMatches
  })
  return user || null
}

async function create(input) {
  if (storageMode === 'mongo') return UserModel.create(input)
  return queueWrite(async () => {
    const users = await readUsers()
    const email = input.email.trim().toLowerCase()
    if (users.some((user) => user.email === email)) {
      const error = new Error('An account with that email already exists.')
      error.code = 11000
      throw error
    }
    if (input.googleId && users.some((user) => user.googleId === input.googleId)) {
      const error = new Error('This Google account is already registered.')
      error.code = 11000
      throw error
    }
    const user = defaults(input)
    user.profile.email = user.email
    await writeUsers([...users, serializeUser(user)])
    return user
  })
}

async function save(user) {
  if (storageMode === 'mongo') return user.save()
  return queueWrite(async () => {
    const users = await readUsers()
    const index = users.findIndex((entry) => entry._id === String(user._id))
    if (index < 0) {
      const error = new Error('Account not found.')
      error.status = 404
      error.code = 'ACCOUNT_NOT_FOUND'
      throw error
    }
    const email = user.email.trim().toLowerCase()
    if (users.some((entry, entryIndex) => entryIndex !== index && entry.email === email)) {
      const error = new Error('An account with that email already exists.')
      error.code = 11000
      throw error
    }
    if (user.resume && !user.resume.data && users[index].resume?.data) {
      user.resume.data = users[index].resume.data
    }
    user.email = email
    user.updatedAt = new Date()
    users[index] = serializeUser(user)
    await writeUsers(users)
    return user
  })
}

function getStorageMode() {
  return storageMode
}

module.exports = {
  configureUserStore,
  create,
  findByEmail,
  findById,
  findByResetToken,
  findGoogleUser,
  getStorageMode,
  save,
}
