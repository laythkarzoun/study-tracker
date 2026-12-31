import mongoose from 'mongoose'
import HttpError from '../middleware/HttpError.js'

export function validId(id) {
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) {
    throw new HttpError(400, 'Invalid id')
  }
  return id
}

export function fields(body, allowed) {
  const data = {}
  for (const key of allowed) {
    const value = body?.[key]
    if (value === undefined) continue
    if (typeof value !== 'string' && !(key === 'dueDate' && value === null)) {
      throw new HttpError(400, 'Validation failed', [{ field: key, message: 'Expected a string' }])
    }
    data[key] = value
  }
  return data
}

// Serialize the two operations that can race to create a dangling reference
// in this single-process API. Release the queue even after a failed write.
let pending = Promise.resolve()
export function changeMembership(operation) {
  const result = pending.then(operation)
  pending = result.catch(() => {})
  return result
}
