import mongoose from 'mongoose'
import options from './options.js'

export const statuses = ['todo', 'doing', 'done']
const schema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  course: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Course' },
  status: { type: String, required: true, enum: statuses, default: 'todo' },
  dueDate: Date
}, options)

export default mongoose.model('Task', schema)
