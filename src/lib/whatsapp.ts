export function whatsappLink(phone: string, text?: string): string {
  const number = toE164(phone).slice(1)
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

/** "+55" + DDD + número. O 55 só conta como país se sobrar DDD + número depois dele (o DDD 55 existe no RS). */
export function toE164(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `+${digits.length >= 12 && digits.startsWith('55') ? digits : `55${digits}`}`
}

export function formatPhone(phone: string): string {
  const raw = phone.replace(/\D/g, '')
  const d = raw.length >= 12 && raw.startsWith('55') ? raw.slice(2) : raw
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return phone
}
