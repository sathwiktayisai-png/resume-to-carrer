require('dotenv').config()
const { createApp } = require('./app')
const { connectDatabase } = require('./db')
const { getServerConfig } = require('./config')

async function start() {
  let config
  try {
    config = getServerConfig()
    await connectDatabase(config)
  } catch (error) {
    console.error(`Jobnexa API could not start: ${error.message}`)
    process.exitCode = 1
    return
  }

  const server = createApp(config).listen(config.port, () => {
    console.log(`Jobnexa API listening on http://localhost:${config.port}`)
  })
  const shutdown = () => server.close(async () => {
    const mongoose = require('mongoose')
    await mongoose.disconnect()
    process.exit(0)
  })
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

start()
