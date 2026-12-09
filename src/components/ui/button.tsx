import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// Fgrapher brand variants. System audit 09/2026: hover lifts 1px with a
// shadow and shifts the fill (never opacity, which muddies dark mode); focus
// is the shared 2px ring. Secondary is a sunken fill with no border so it no
// longer duplicates outline. Under reduced motion only the colours change.
// Moss + cream (owner, 09/12/2026), after Starbucks' buttons: a full pill,
// sentence-case label, and a press that shrinks to 0.95. md and lg are at
// least 44px and 48px tall so a thumb can hit them; sm stays compact for
// dense rows.
const buttonVariants = cva(
  "group/button inline-flex cursor-pointer shrink-0 items-center justify-center gap-1.5 rounded-full border border-transparent bg-clip-padding font-semibold tracking-[-0.01em] whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform,scale,opacity] duration-[var(--fg-dur-150)] ease-fg-out outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus active:not-aria-[haspopup]:scale-[0.95] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50 aria-invalid:border-danger [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "bg-brand-primary text-text-on-brand hover:-translate-y-px hover:bg-brand-primary-hover hover:shadow-[var(--shadow-md)]",
        // Deep moss, the "Đăng ký" button of the moss + cream mockups; cream
        // with deep-moss type on the dark page. Label colour forced with `!`:
        // rendered as a link, some containers colour their links (the
        // header did), which turned the label dark on the fill.
        accent:
          "bg-green-900 text-white! hover:-translate-y-px hover:bg-green-800 hover:shadow-[var(--shadow-md)] dark:bg-neutral-900 dark:text-green-900! dark:hover:bg-neutral-950",
        secondary:
          "bg-neutral-100 text-text-primary hover:-translate-y-px hover:bg-neutral-200 hover:shadow-[var(--shadow-sm)]",
        ghost: "text-text-secondary hover:bg-bg-sunken hover:text-text-primary",
        outline:
          "border-text-primary bg-transparent text-text-primary hover:-translate-y-px hover:bg-bg-sunken hover:shadow-[var(--shadow-sm)]",
        destructive:
          "bg-danger-bg text-danger hover:-translate-y-px hover:bg-[color-mix(in_oklab,var(--danger-bg),var(--danger)_14%)] hover:shadow-[var(--shadow-sm)]",
        link: "tracking-normal normal-case text-text-link underline-offset-4 hover:text-text-primary hover:underline",
      },
      size: {
        sm: "px-3 py-[7px] text-meta",
        md: "min-h-11 px-5 py-2.5 text-body-sm",
        lg: "min-h-12 px-6 py-3 text-body-md",
        icon: "size-10 px-0 py-0",
        "icon-sm": "size-8 px-0 py-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
