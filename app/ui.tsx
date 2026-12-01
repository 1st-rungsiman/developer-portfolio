import type { ComponentProps } from 'react'
import { cva } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'

const buttonVariants = cva('inline-flex min-h-10 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium disabled:opacity-50', {
  variants: {
    variant: {
      default: 'border-slate-900 bg-slate-900 text-white hover:bg-slate-700',
      outline: 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100',
    },
  },
  defaultVariants: { variant: 'default' },
})
export function Button({ className, variant, ...props }: ComponentProps<'button'> & { variant?: 'default' | 'outline' }) {
  return <button className={twMerge(buttonVariants({ variant }),className)} {...props} />
}
