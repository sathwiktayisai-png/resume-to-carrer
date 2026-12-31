const { Router } = require('express')
const { requireAuth } = require('../middleware/auth')
const { getJob, searchJobs } = require('../services/jobicy')

function createJobsRouter(config) {
  const router = Router()
  router.use(requireAuth(config))

  router.get('/', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : ''
    const location = typeof req.query.location === 'string' ? req.query.location.slice(0, 100) : ''
    const internshipsOnly = req.query.internships === 'true'
    const sort = req.query.sort === 'recent' ? 'recent' : 'match'
    const skills = [...req.user.skills, ...req.user.profile.skills.split(',').map((skill) => skill.trim()).filter(Boolean)].slice(0, 100)
    if (req.user.profile.title) skills.push(req.user.profile.title)
    const result = await searchJobs({
      query: query || req.user.profile.interest || req.user.profile.title || '',
      location,
      sort,
      internshipsOnly,
      skills,
    })
    return res.json({ ...result, source: 'Jobicy', attributionUrl: 'https://jobicy.com/jobs-rss-feed' })
  })

  router.get('/:jobId', async (req, res) => {
    const profileSkills = req.user.profile.skills.split(',').map((skill) => skill.trim()).filter(Boolean)
    const job = await getJob(req.params.jobId, [...req.user.skills, ...profileSkills].slice(0, 100))
    if (!job) return res.status(404).json({ error: { code: 'JOB_NOT_FOUND', message: 'That opportunity is no longer available.' } })
    return res.json({ job, source: 'Jobicy', attributionUrl: 'https://jobicy.com/jobs-rss-feed' })
  })

  return router
}

module.exports = { createJobsRouter }
