import mongoose from 'mongoose'
import config from './config.js'
import Course from './models/Course.js'
import Task from './models/Task.js'

const samples = [
  ['WEB101', 'Web Programming', [
    ['Test the course form', 'doing'],
    ['Sketch the task filters', 'done'],
    ['Check deep links', 'todo']
  ]],
  ['DB201', 'Database Systems', [
    ['Review unique indexes', 'todo'],
    ['Draw the course relationship', 'done']
  ]]
]

try {
  await mongoose.connect(config.uri)
  await Course.init()
  for (const [code, name, tasks] of samples) {
    const course = await Course.findOne({ code }) || await Course.create({ code, name })
    for (const [title, status] of tasks) {
      if (!await Task.exists({ course: course.id, title })) {
        await Task.create({ course: course.id, title, status })
      }
    }
  }
  console.log('Courses:', await Course.countDocuments(), 'Tasks:', await Task.countDocuments())
} finally {
  await mongoose.disconnect()
}
