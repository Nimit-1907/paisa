import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("shine rounded-control bg-surface-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
