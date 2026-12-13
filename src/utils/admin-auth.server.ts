export function verifyAdminPin(pin: string) {
  const expected = process.env.ADMIN_PIN?.trim()
  if (!expected) throw new Error('Admin access is not configured. Set ADMIN_PIN on the server.')
  if (!pin?.trim() || pin.trim() !== expected) throw new Error('Incorrect admin PIN.')
}
