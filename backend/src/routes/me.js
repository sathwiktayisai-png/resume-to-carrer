const { Router } = require('express')
const multer = require('multer')
const path = require('node:path')
const User = require('../models/userStore')
const { requireAuth } = require('../middleware/auth')

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const allowed = new Map([
      ['.pdf', 'application/pdf'],
      ['.doc', 'application/msword'],
      ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ])
    const extension = file.originalname.toLowerCase().match(/\.[^.]+$/)?.[0]
    if (!extension || allowed.get(extension) !== file.mimetype) {
      const error = new Error('Upload a PDF, DOC, or DOCX resume.')
      error.status = 400
      error.code = 'INVALID_RESUME_TYPE'
      return callback(error)
    }
    return callback(null, true)
  },
})

const PROFILE_FIELDS = ['name', 'title', 'location', 'bio', 'email', 'experience', 'interest', 'skills', 'portfolio', 'linkedin', 'photo']
const PREFERENCE_FIELDS = ['opportunities', 'weeklyDigest', 'productNotes', 'profileVisibility']
const VISIBILITIES = new Set(['Just me', 'Recruiters', 'Public'])
const MAX_LIST_ITEMS = 100

function addActivity(user, type, text) {
  user.activity.unshift({ type, text, createdAt: new Date() })
  if (user.activity.length > 200) user.activity.length = 200
}

function normalizeStringList(value, label) {
  if (!Array.isArray(value) || value.length > MAX_LIST_ITEMS || value.some((entry) => typeof entry !== 'string' || !entry.trim() || entry.length > 200)) {
    const error = new Error(`${label} must be a list of up to ${MAX_LIST_ITEMS} non-empty strings.`)
    error.status = 400
    error.code = 'INVALID_LIST'
    throw error
  }
  return [...new Set(value.map((entry) => entry.trim()))]
}

function safeResume(resume) {
  if (!resume?.fileName) return null
  return {
    name: resume.fileName,
    size: resume.size,
    mimeType: resume.mimeType,
    uploadedAt: resume.uploadedAt,
  }
}

function plainProfile(profile) {
  return typeof profile.toObject === 'function' ? profile.toObject() : { ...profile }
}

function createMeRouter(config) {
  const router = Router()
  router.use(requireAuth(config))

  router.get('/profile', (req, res) => {
    const profile = plainProfile(req.user.profile)
    profile.name = req.user.name
    profile.email = req.user.email
    return res.json({ profile })
  })

  router.put('/profile', async (req, res) => {
    if (!req.body.profile || typeof req.body.profile !== 'object' || Array.isArray(req.body.profile)) {
      return res.status(400).json({ error: { code: 'INVALID_PROFILE', message: 'A profile object is required.' } })
    }
    for (const [field, value] of Object.entries(req.body.profile)) {
      if (!PROFILE_FIELDS.includes(field) || typeof value !== 'string' || value.length > (field === 'photo' ? 2100000 : 1000)) {
        return res.status(400).json({ error: { code: 'INVALID_PROFILE', message: `The profile field "${field}" is invalid.` } })
      }
      if (field === 'email' && value.trim().toLowerCase() !== req.user.email) {
        return res.status(400).json({ error: { code: 'EMAIL_CHANGE_UNAVAILABLE', message: 'Your account email cannot be changed from the profile page.' } })
      }
      if (field === 'photo' && value && !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)) {
        return res.status(400).json({ error: { code: 'INVALID_PROFILE_PHOTO', message: 'Profile photos must be JPG, PNG, or WebP data URLs.' } })
      }
      req.user.profile[field] = value.trim()
    }
    req.user.name = req.user.profile.name || req.user.name
    req.user.profile.name = req.user.name
    req.user.profile.email = req.user.email
    addActivity(req.user, 'Your profile', 'Updated your career profile.')
    await User.save(req.user)
    const profile = plainProfile(req.user.profile)
    profile.email = req.user.email
    return res.json({ profile })
  })

  router.get('/preferences', (req, res) => res.json({ preferences: req.user.preferences }))
  router.put('/preferences', async (req, res) => {
    const preferences = req.body.preferences
    if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences) ||
      Object.keys(preferences).some((field) => !PREFERENCE_FIELDS.includes(field)) ||
      ['opportunities', 'weeklyDigest', 'productNotes'].some((field) => typeof preferences[field] !== 'boolean') ||
      !VISIBILITIES.has(preferences.profileVisibility)) {
      return res.status(400).json({ error: { code: 'INVALID_PREFERENCES', message: 'Choose valid notification and profile visibility settings.' } })
    }
    req.user.preferences = preferences
    await User.save(req.user)
    return res.json({ preferences: req.user.preferences })
  })

  router.get('/skills', (req, res) => res.json({ skills: req.user.skills }))
  router.put('/skills', async (req, res) => {
    try {
      req.user.skills = normalizeStringList(req.body.skills, 'Skills')
    } catch (error) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } })
    }
    addActivity(req.user, 'Skills', 'Updated your skills toolkit.')
    await User.save(req.user)
    return res.json({ skills: req.user.skills })
  })

  router.get('/roadmap', (req, res) => res.json({ roadmap: req.user.roadmap }))
  router.put('/roadmap', async (req, res) => {
    const roadmap = req.body.roadmap
    if (!Array.isArray(roadmap) || roadmap.length > MAX_LIST_ITEMS || roadmap.some((step) =>
      !step || typeof step !== 'object' || typeof step.id !== 'string' || typeof step.title !== 'string' ||
      typeof step.description !== 'string' || typeof step.done !== 'boolean' || typeof step.link !== 'string' || !step.link.startsWith('/'))) {
      return res.status(400).json({ error: { code: 'INVALID_ROADMAP', message: 'The roadmap data is invalid.' } })
    }
    req.user.roadmap = roadmap.map((step) => ({
      id: step.id.slice(0, 100),
      title: step.title.slice(0, 200),
      description: step.description.slice(0, 500),
      time: typeof step.time === 'string' ? step.time.slice(0, 50) : '',
      category: typeof step.category === 'string' ? step.category.slice(0, 100) : '',
      impact: typeof step.impact === 'string' ? step.impact.slice(0, 150) : '',
      link: step.link.slice(0, 200),
      done: step.done,
    }))
    addActivity(req.user, 'Career plan', 'Updated your career roadmap.')
    await User.save(req.user)
    return res.json({ roadmap: req.user.roadmap })
  })

  router.get('/saved-jobs', (req, res) => res.json({ jobIds: req.user.savedJobs }))
  router.put('/saved-jobs', async (req, res) => {
    try {
      req.user.savedJobs = normalizeStringList(req.body.jobIds, 'Saved jobs')
    } catch (error) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } })
    }
    addActivity(req.user, 'Opportunities', 'Updated your saved opportunities.')
    await User.save(req.user)
    return res.json({ jobIds: req.user.savedJobs })
  })

  router.get('/applications', (req, res) => res.json({ jobIds: req.user.applications }))
  router.put('/applications', async (req, res) => {
    try {
      req.user.applications = normalizeStringList(req.body.jobIds, 'Applications')
    } catch (error) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } })
    }
    addActivity(req.user, 'Opportunities', 'Updated your application list.')
    await User.save(req.user)
    return res.json({ jobIds: req.user.applications })
  })

  router.get('/activity', (req, res) => res.json({
    items: req.user.activity.map((item, index) => ({
      id: `${req.user.id}-${index}-${item.createdAt.getTime()}`,
      type: item.type,
      text: item.text,
      createdAt: item.createdAt,
      time: item.createdAt.toLocaleString(),
    })),
  }))

  router.get('/dashboard', (req, res) => {
    const range = [7, 30, 90].includes(Number(req.query.range)) ? Number(req.query.range) : 7
    const now = Date.now()
    const interval = range * 24 * 60 * 60 * 1000 / 7
    const careerActivity = Array.from({ length: 7 }, (_, index) => {
      const start = now - (7 - index) * interval
      const end = start + interval
      const events = req.user.activity.filter((item) => item.createdAt.getTime() >= start && item.createdAt.getTime() < end)
      const label = range === 7
        ? new Date(start + interval / 2).toLocaleDateString('en-US', { weekday: 'short' })
        : `Period ${index + 1}`
      return {
        day: label,
        views: events.length,
        applications: events.filter((item) => /application/i.test(item.text)).length,
      }
    })
    return res.json({
      metrics: {
      skillsCount: req.user.skills.length,
      savedJobsCount: req.user.savedJobs.length,
      applicationsCount: req.user.applications.length,
      activitiesCount: req.user.activity.length,
      resumeUploaded: Boolean(req.user.resume?.fileName),
      careerActivity,
      },
    })
  })

  router.get('/resume', (req, res) => res.json({ resume: safeResume(req.user.resume) }))
  router.get('/resume/analysis', (req, res) => {
    const profile = req.user.profile
    const skills = [...new Set([
      ...req.user.skills,
      ...profile.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
    ])]
    const checks = [
      {
        id: 'resume',
        title: 'Resume on file',
        complete: Boolean(req.user.resume?.fileName),
        copy: req.user.resume?.fileName
          ? `${req.user.resume.fileName} is stored privately in your workspace.`
          : 'Upload a resume to keep your document ready for your next opportunity.',
      },
      {
        id: 'role',
        title: 'Current role',
        complete: Boolean(profile.title),
        copy: profile.title ? `Your profile identifies you as ${profile.title}.` : 'Add your current role to give your career story more context.',
      },
      {
        id: 'experience',
        title: 'Experience',
        complete: Boolean(profile.experience),
        copy: profile.experience ? `Your profile includes ${profile.experience} of experience.` : 'Add your experience so your background is easier to understand.',
      },
      {
        id: 'direction',
        title: 'Career direction',
        complete: Boolean(profile.interest),
        copy: profile.interest ? `You are exploring ${profile.interest}.` : 'Add a role or field you are curious about to clarify your next step.',
      },
      {
        id: 'skills',
        title: 'Skills',
        complete: skills.length > 0,
        copy: skills.length ? `${skills.length} skill${skills.length === 1 ? '' : 's'} saved to your career profile.` : 'Add a few skills to make your experience easier to find.',
      },
      {
        id: 'about',
        title: 'Professional summary',
        complete: Boolean(profile.bio),
        copy: profile.bio ? 'Your profile includes a professional introduction.' : 'Add a short introduction to bring your profile and resume together.',
      },
    ]
    const completedChecks = checks.filter((check) => check.complete).length
    return res.json({
      analysis: {
        score: Math.round(completedChecks / checks.length * 100),
        resume: safeResume(req.user.resume),
        experience: profile.experience || '',
        skillsCount: skills.length,
        careerDirection: profile.interest || '',
        checks,
        source: 'Saved resume metadata and career profile',
        documentAnalyzed: false,
      },
    })
  })
  router.post('/resume', upload.single('resume'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: { code: 'RESUME_REQUIRED', message: 'Choose a resume file to upload.' } })
    req.user.resume = {
      fileName: path.basename(req.file.originalname.replace(/\\/g, '/')).replace(/[\r\n"]/g, '').slice(0, 255),
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedAt: new Date(),
      data: req.file.buffer,
    }
    addActivity(req.user, 'Resume', 'Uploaded a new resume.')
    await User.save(req.user)
    return res.status(201).json({ resume: safeResume(req.user.resume) })
  })
  router.delete('/resume', async (req, res) => {
    req.user.resume = undefined
    addActivity(req.user, 'Resume', 'Removed your resume.')
    await User.save(req.user)
    return res.status(204).end()
  })
  router.get('/resume/download', async (req, res) => {
    const user = await User.findById(req.user.id, { includeResumeData: true })
    if (!user?.resume?.data) return res.status(404).json({ error: { code: 'RESUME_NOT_FOUND', message: 'Upload a resume before downloading it.' } })
    const filename = encodeURIComponent(user.resume.fileName.replace(/[\r\n"]/g, ''))
    res.set({
      'Content-Type': user.resume.mimeType,
      'Content-Disposition': `attachment; filename*=UTF-8''${filename}`,
      'Content-Length': user.resume.size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    })
    return res.send(user.resume.data)
  })

  return router
}

module.exports = { createMeRouter }
