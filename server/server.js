import config from './config.js'
import mongoose from 'mongoose'
import app from './app.js'
import Course from './models/Course.js'

try {
  await mongoose.connect(config.uri)
  await Course.init()
  app.listen(config.port, '0.0.0.0', () => console.log('Listening on', config.port))
} catch (error) {
  console.error('Database startup failed:', error.name)
  process.exit(1)
}
