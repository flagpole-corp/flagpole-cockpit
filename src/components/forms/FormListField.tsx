import { useEffect, useState } from 'react'
import type { Control, FieldValues, Path } from 'react-hook-form'
import { useController } from 'react-hook-form'
import type { TextFieldProps } from '@mui/material'
import { TextField } from '@mui/material'

interface FormListFieldProps<T extends FieldValues> extends Omit<TextFieldProps, 'name' | 'value' | 'onChange'> {
  control: Control<T>
  name: Path<T>
}

const toText = (value: unknown): string =>
  Array.isArray(value) ? value.join('; ') : typeof value === 'string' ? value : ''

const toList = (text: string): string[] =>
  text
    .split(/[;,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)

/**
 * A text input for a list of strings ("a; b, c"). Stores a string[] in the form,
 * so saved lists round-trip intact when the flag is edited again.
 */
export function FormListField<T extends FieldValues>({
  control,
  name,
  helperText,
  ...props
}: FormListFieldProps<T>): JSX.Element {
  const {
    field,
    fieldState: { error },
  } = useController({ name, control })
  const [text, setText] = useState(() => toText(field.value))

  // Pick up values set from outside (e.g. form reset) without fighting the user's typing.
  useEffect(() => {
    if (toList(text).join('\u0000') !== toList(toText(field.value)).join('\u0000')) {
      setText(toText(field.value))
    }
  }, [field.value])

  return (
    <TextField
      size="medium"
      {...props}
      name={field.name}
      inputRef={field.ref}
      value={text}
      onBlur={field.onBlur}
      onChange={(e): void => {
        setText(e.target.value)
        field.onChange(toList(e.target.value))
      }}
      error={!!error}
      helperText={error?.message ?? helperText}
    />
  )
}
