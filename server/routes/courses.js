import { Router } from 'express'
import Course from '../models/Course.js'
import Task from '../models/Task.js'
import HttpError from '../middleware/HttpError.js'
import { fields, validId, changeMembership } from './helpers.js'

const router = Router()
const editable = ['name', 'code']

async function find(id) {
  const course = await Course.findById(validId(id))
  if (!course) throw new HttpError(404, 'Course not found')
  return course
}

router.get('/', async (req, res) => {
  res.json(await Course.find().sort({ name: 1 }))
})

router.post('/', async (req, res) => {
  res.status(201).json(await Course.create(fields(req.body, editable)))
})

router.get('/:id', async (req, res) => {
  res.json(await find(req.params.id))
})

router.patch('/:id', async (req, res) => {
  const course = await find(req.params.id)
  course.set(fields(req.body, editable))
  res.json(await course.save())
})

router.delete('/:id', async (req, res) => {
  await changeMembership(async () => {
    const course = await find(req.params.id)
    if (await Task.exists({ course: course.id })) {
      throw new HttpError(409, 'Delete the tasks in this course first')
    }
    await course.deleteOne()
  })
  res.sendStatus(204)
})

export default router
