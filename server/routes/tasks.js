import { Router } from 'express'
import Course from '../models/Course.js'
import Task, { statuses } from '../models/Task.js'
import HttpError from '../middleware/HttpError.js'
import { fields, validId, changeMembership } from './helpers.js'

const router = Router()
const editable = ['title', 'status', 'dueDate']
const populateCourse = { path: 'course', select: 'name code' }

function positive(value, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > max) {
    throw new HttpError(400, 'Invalid pagination')
  }
  return Number(value)
}

async function find(id) {
  const task = await Task.findById(validId(id))
  if (!task) throw new HttpError(404, 'Task not found')
  return task
}

router.get('/', async (req, res) => {
  const { status, course, page = '1', limit = '10' } = req.query
  const size = positive(limit, 50)
  const number = positive(page, Math.floor(Number.MAX_SAFE_INTEGER / size))
  const filter = {}
  if (course !== undefined) filter.course = validId(course)
  if (status !== undefined) {
    if (!statuses.includes(status)) throw new HttpError(400, 'Invalid status')
    filter.status = status
  }
  const items = await Task.find(filter).sort({ createdAt: -1, _id: -1 })
    .skip((number - 1) * size).limit(size).populate(populateCourse)
  const total = await Task.countDocuments(filter)
  res.json({ items, page: number, limit: size, total })
})

router.post('/', async (req, res) => {
  const data = fields(req.body, [...editable, 'course'])
  const task = await changeMembership(async () => {
    if (data.course !== undefined && !await Course.exists({ _id: validId(data.course) })) {
      throw new HttpError(404, 'Course does not exist')
    }
    return Task.create(data)
  })
  res.status(201).json(await task.populate(populateCourse))
})

router.get('/:id', async (req, res) => {
  const task = await find(req.params.id)
  res.json(await task.populate(populateCourse))
})

router.patch('/:id', async (req, res) => {
  const task = await find(req.params.id)
  task.set(fields(req.body, editable))
  await task.save()
  res.json(await task.populate(populateCourse))
})

router.delete('/:id', async (req, res) => {
  const task = await find(req.params.id)
  await task.deleteOne()
  res.sendStatus(204)
})

export default router
