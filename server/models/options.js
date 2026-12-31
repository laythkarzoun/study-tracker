export default {
  timestamps: true,
  toJSON: {
    transform(doc, value) {
      value.id = String(value._id)
      delete value._id
      delete value.__v
      return value
    }
  }
}
