const COLORS = ['#5148ff', '#f14937', '#635bff', '#146ef5', '#58a879', '#d4788b']
const FEED_URL = 'https://jobicy.com/api/jobs'
const CACHE_DURATION = 60 * 60 * 1000

let cachedFeed
let feedRequest

function providerError(message, status = 502, code = 'JOB_PROVIDER_ERROR') {
  const error = new Error(message)
  error.status = status
  error.code = code
  return error
}

function decodeHtml(text) {
  const namedEntities = {
    amp: '&',
    apos: "'",
    bull: '•',
    hellip: '…',
    ldquo: '"',
    lsquo: "'",
    mdash: '—',
    nbsp: ' ',
    ndash: '–',
    quot: '"',
    rdquo: '"',
    rsquo: "'",
  }
  return text
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, value) => {
      if (value[0] !== '#') return namedEntities[value.toLowerCase()] ?? entity
      const codePoint = value[1].toLowerCase() === 'x'
        ? Number.parseInt(value.slice(2), 16)
        : Number.parseInt(value.slice(1), 10)
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : ' '
    })
}

function plainText(value) {
  if (typeof value !== 'string') return ''
  return decodeHtml(value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16000)
}

function relativeDate(value) {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return 'Date unavailable'
  const days = Math.max(0, Math.floor((Date.now() - timestamp) / 86400000))
  if (days === 0) return 'Today'
  if (days === 1) return '1 day ago'
  if (days < 7) return `${days} days ago`
  return `${Math.floor(days / 7)} weeks ago`
}

function formatSalary(minimum, maximum, currency = 'USD', period = '') {
  const min = Number(minimum)
  const max = Number(maximum)
  const hasMin = minimum !== null && minimum !== undefined && Number.isFinite(min)
  const hasMax = maximum !== null && maximum !== undefined && Number.isFinite(max)
  if (!hasMin && !hasMax) return 'Salary not listed'
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'USD'
  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: safeCurrency,
    maximumFractionDigits: 0,
  })
  const amount = hasMin && hasMax
    ? `${formatter.format(min)}–${formatter.format(max)}`
    : formatter.format(hasMin ? min : max)
  const normalizedPeriod = typeof period === 'string'
    ? period.replace(/ly$/, '').replace(/^per[- ]?/i, '').toLowerCase()
    : ''
  return normalizedPeriod ? `${amount} / ${normalizedPeriod}` : amount
}

function safeSourceUrl(value) {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'jobicy.com' ? url.toString() : ''
  } catch {
    return ''
  }
}

function colorFor(company) {
  let hash = 0
  for (const character of company) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return COLORS[hash % COLORS.length]
}

function scoreMatch(job, skills) {
  const uniqueSkills = [...new Set(skills.map((skill) => skill.trim().toLowerCase()).filter(Boolean))]
  if (!uniqueSkills.length) return null
  const haystack = `${job.title} ${job.description} ${job.industry.join(' ')}`.toLowerCase()
  return Math.round((uniqueSkills.filter((skill) => haystack.includes(skill)).length / uniqueSkills.length) * 100)
}

function mapJob(job, skills = []) {
  const sourceUrl = safeSourceUrl(job.url)
  const id = Number(job.id)
  const title = plainText(job.jobTitle)
  const company = plainText(job.companyName)
  if (!Number.isSafeInteger(id) || id < 1 || !title || !company || !sourceUrl) return null

  const description = plainText(job.jobExcerpt || job.jobDescription)
  const fullDescription = plainText(job.jobDescription || job.jobExcerpt)
  const industry = Array.isArray(job.jobIndustry) ? job.jobIndustry.filter((item) => typeof item === 'string') : []
  const types = Array.isArray(job.jobType) ? job.jobType.filter((item) => typeof item === 'string') : []
  const levelText = `${job.jobLevel || ''} ${title} ${types.join(' ')}`
  let level = 'Not specified'
  if (/intern/i.test(levelText)) level = 'Internship'
  else if (/entry|junior/i.test(levelText)) level = 'Entry level'
  else if (/senior|lead|principal|executive/i.test(levelText)) level = 'Senior level'
  else if (/mid|intermediate/i.test(levelText)) level = 'Mid level'

  const location = plainText(job.jobGeo) || 'Location not specified'
  const searchableText = `${title} ${company} ${location} ${description} ${fullDescription} ${industry.join(' ')} ${types.join(' ')}`
  const normalizedSkills = [...new Set(skills.map((skill) => skill.trim()).filter(Boolean))]
  const matched = normalizedSkills.filter((skill) => searchableText.toLowerCase().includes(skill.toLowerCase()))
  const postedAt = typeof job.pubDate === 'string' && Number.isFinite(Date.parse(job.pubDate))
    ? new Date(job.pubDate).toISOString()
    : null

  return {
    id: String(id),
    company,
    logo: company.charAt(0).toUpperCase(),
    color: colorFor(company),
    title,
    location,
    level,
    type: types.join(', ') || 'Employment type not listed',
    salary: formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency || 'USD', job.salaryPeriod),
    match: scoreMatch({ title, description: fullDescription, industry }, normalizedSkills),
    posted: relativeDate(postedAt),
    postedAt,
    description,
    fullDescription,
    skills: matched.slice(0, 8),
    url: sourceUrl,
    source: 'Jobicy',
  }
}

async function loadFeed() {
  if (cachedFeed && Date.now() - cachedFeed.fetchedAt < CACHE_DURATION) return cachedFeed
  if (feedRequest) return feedRequest

  feedRequest = (async () => {
    const params = new URLSearchParams({
      count: '200',
      geo: (process.env.JOBICY_GEO || 'usa').trim().toLowerCase(),
    })
    let response
    try {
      response = await fetch(`${FEED_URL}?${params}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      })
    } catch (cause) {
      throw providerError(cause.name === 'TimeoutError'
        ? 'The Jobicy job feed timed out. Please try again later.'
        : 'The Jobicy job feed could not be reached. Check the connection and try again.')
    }

    if (response.status === 429) {
      throw providerError('The Jobicy job feed is rate-limited. Please wait before retrying.', 503, 'JOB_PROVIDER_RATE_LIMITED')
    }
    if (!response.ok) {
      throw providerError(`The Jobicy job feed returned HTTP ${response.status}.`)
    }

    let payload
    try {
      payload = await response.json()
    } catch {
      throw providerError('The Jobicy job feed returned an unreadable response.')
    }
    if (payload.success === false || !Array.isArray(payload.jobs)) {
      throw providerError('The Jobicy job feed returned an invalid response.')
    }

    cachedFeed = {
      jobs: payload.jobs,
      lastUpdated: typeof payload.lastUpdate === 'string' ? payload.lastUpdate : '',
      fetchedAt: Date.now(),
    }
    return cachedFeed
  })()

  try {
    return await feedRequest
  } finally {
    feedRequest = null
  }
}

function matchesSearch(job, query, location, internshipsOnly) {
  const text = `${job.title} ${job.company} ${job.location} ${job.description} ${job.fullDescription} ${job.type} ${job.level} ${job.skills.join(' ')}`
    .toLowerCase()
  const queryMatches = query.trim().toLowerCase().split(/\s+/).filter(Boolean).every((term) => text.includes(term))
  const locationMatches = !location || job.location.toLowerCase().includes(location.trim().toLowerCase())
  const internshipMatches = !internshipsOnly || job.level === 'Internship'
  return queryMatches && locationMatches && internshipMatches
}

async function searchJobs({ query = '', location = '', sort = 'match', internshipsOnly = false, skills = [] }) {
  const feed = await loadFeed()
  const jobs = feed.jobs
    .map((job) => mapJob(job, skills))
    .filter((job) => job && matchesSearch(job, query, location, internshipsOnly))

  if (sort === 'recent') {
    jobs.sort((first, second) => (Date.parse(second.postedAt) || 0) - (Date.parse(first.postedAt) || 0))
  } else {
    jobs.sort((first, second) => (second.match ?? -1) - (first.match ?? -1))
  }

  return { jobs, lastUpdated: feed.lastUpdated, refreshedAt: new Date(feed.fetchedAt).toISOString() }
}

async function getJob(id, skills = []) {
  if (!/^\d+$/.test(id)) return null
  const feed = await loadFeed()
  const job = feed.jobs.find((entry) => String(entry.id) === id)
  return job ? mapJob(job, skills) : null
}

module.exports = { getJob, searchJobs }
