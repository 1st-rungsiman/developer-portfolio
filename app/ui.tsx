// Based on the shadcn/ui New York Button (MIT). Adapted to the Suite palette.
import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

const buttonVariants = cva(
  'inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'border-slate-900 bg-slate-900 text-white hover:bg-slate-700',
        outline: 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)
export function Button({
  className, variant = 'default', asChild = false, ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return <Component data-slot="button" data-variant={variant}
    className={twMerge(clsx(buttonVariants({variant}), className))} {...props} />
}
