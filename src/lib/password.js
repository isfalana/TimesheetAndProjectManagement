/**
 * Aturan kata sandi frontend.
 *
 * Backend saat ini hanya memvalidasi panjang minimal 8 karakter. Validasi
 * kombinasi karakter dilakukan di frontend agar semua form (profil, tambah
 * pengguna, dan reset kata sandi) memakai aturan yang sama.
 */

export const PASSWORD_REQUIREMENT_TEXT =
  'Minimal 8 karakter, mengandung huruf besar, huruf kecil, angka, dan simbol.'

export function validatePassword(value) {
  const password = value || ''
  const checks = {
    length: password.length >= 8,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9\s]/.test(password),
    noSpace: !/\s/.test(password),
  }

  const missing = []
  if (!checks.length) missing.push('minimal 8 karakter')
  if (!checks.lowercase) missing.push('huruf kecil')
  if (!checks.uppercase) missing.push('huruf besar')
  if (!checks.number) missing.push('angka')
  if (!checks.symbol) missing.push('simbol')
  if (!checks.noSpace) missing.push('tanpa spasi')

  return {
    valid: missing.length === 0,
    checks,
    message:
      missing.length === 0
        ? ''
        : `Kata sandi harus memuat ${missing.join(', ')}.`,
  }
}
