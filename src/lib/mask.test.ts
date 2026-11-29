import { describe, expect, it } from 'vitest'
import { maskCode, maskPhone, phoneDigits } from './mask'

describe('máscaras', () => {
  it('formata celular e fixo enquanto digita', () => {
    expect(maskPhone('')).toBe('')
    expect(maskPhone('1')).toBe('(1')
    expect(maskPhone('119')).toBe('(11) 9')
    expect(maskPhone('1198765')).toBe('(11) 9876-5')
    expect(maskPhone('11987654321')).toBe('(11) 98765-4321')
    expect(maskPhone('1134567890')).toBe('(11) 3456-7890')
  })

  it('aceita telefone colado com +55, espaços e traços', () => {
    expect(maskPhone('+55 (11) 98765-4321')).toBe('(11) 98765-4321')
    expect(phoneDigits('5511987654321')).toBe('11987654321')
    expect(phoneDigits('55987654321')).toBe('55987654321') // DDD 55 (RS), sem código do país
  })

  it('limita ao tamanho máximo', () => {
    expect(maskPhone('119876543219999')).toBe('(11) 98765-4321')
  })

  it('agrupa o código de acesso', () => {
    expect(maskCode('123')).toBe('123')
    expect(maskCode('123456')).toBe('123 456')
    expect(maskCode('12a3 4567')).toBe('123 456')
  })
})
