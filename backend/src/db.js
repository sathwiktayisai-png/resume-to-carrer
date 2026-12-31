const mongoose = require('mongoose')
const { configureUserStore } = require('./models/userStore')

async function connectDatabase(config) {
  configureUserStore(config)
  if (config.storageMode === 'file') return { mode: 'file' }
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 })
  return mongoose.connection
}

module.exports = { connectDatabase }
