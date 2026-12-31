import mongoose from 'mongoose'
import options from './options.js'

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  code: { type: String, required: true, trim: true, uppercase: true, unique: true }
}, options)

export default mongoose.model('Course', schema)
