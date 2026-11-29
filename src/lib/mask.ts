/** Só os dígitos de um telefone (DDD + número), sem o código do país 55 colado por "copiar e colar". */
export function phoneDigits(value: string): string {
  const digits = value.replace(/\D/g, '')
  return (digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits).slice(0, 11)
}

/** Máscara de telefone enquanto se digita: "(11) 98765-4321" (celular) ou "(11) 3456-7890" (fixo). */
export function maskPhone(value: string): string {
  const d = phoneDigits(value)
  if (d.length === 0) return ''
  if (d.length <= 2) return `(${d}`
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

/** Código de acesso do paciente: "123 456". */
export function maskCode(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 6)
  return d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d
}
