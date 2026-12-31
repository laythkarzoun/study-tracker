const { MONGODB_URI, PORT = '3000', NODE_ENV = 'development' } = process.env
if (!MONGODB_URI?.trim()) {
  console.error('Missing MONGODB_URI')
  process.exit(1)
}
const port = Number(PORT)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Invalid PORT')
  process.exit(1)
}
export default Object.freeze({ uri: MONGODB_URI, port, nodeEnv: NODE_ENV })
