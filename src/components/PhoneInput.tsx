import type { InputHTMLAttributes } from 'react'
import { maskPhone, phoneDigits } from '../lib/mask'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  /** Apenas os dígitos (DDD + número). */
  value: string
  onChange: (digits: string) => void
}

/** Campo de telefone com máscara "(11) 98765-4321"; o valor guardado são só os dígitos. */
export default function PhoneInput({ value, onChange, ...rest }: Props) {
  return (
    <input
      type="tel"
      inputMode="tel"
      autoComplete="tel-national"
      placeholder="(11) 98765-4321"
      maxLength={15}
      {...rest}
      value={maskPhone(value)}
      onChange={(e) => onChange(phoneDigits(e.target.value))}
    />
  )
}
