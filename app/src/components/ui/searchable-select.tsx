import { useMemo, useState } from "react"
import { defaultFilter } from "cmdk"
import { ChevronDownIcon } from "lucide-react"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./command"
import { Popover, PopoverContent, PopoverTrigger } from "./popover"
import { selectTriggerClass } from "./select"
import { Text } from "./text"

const batchSize = 40

type SearchableSelectProps = {
  label: string
  value?: string | null
  options: string[]
  labels?: ReadonlyMap<string, string>
  onValueChange: (value: string) => void
  searchPlaceholder: string
  emptyMessage: string
  disabled?: boolean
  size?: "sm" | "default"
  className?: string
}

export function SearchableSelect({
  label, value, options, labels, onValueChange, searchPlaceholder, emptyMessage,
  disabled, size = "default", className,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [limit, setLimit] = useState(batchSize)
  const matches = useMemo(() => {
    const query = search.trim()
    if (!query) return options
    return options.map(key => ({
      key, score: defaultFilter(key, query, labels ? [labels.get(key) ?? key] : []),
    })).filter(entry => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(entry => entry.key)
  }, [options, labels, search])
  const visible = matches.slice(0, limit)

  function filter(query: string) {
    setSearch(query)
    setLimit(batchSize)
  }

  return <Popover open={open} onOpenChange={next => {
    if (next) filter("")
    setOpen(next)
  }}>
    <PopoverTrigger type="button" disabled={disabled} data-size={size}
      aria-label={value ? `${label}, ${labels?.get(value) ?? value}` : label}
      className={selectTriggerClass(className)}>
      <Text as="span" variant="subheadline" lines={1} className="truncate">
        {value ? labels?.get(value) ?? value : label}
      </Text>
      <ChevronDownIcon className="size-4 text-muted-foreground" />
    </PopoverTrigger>
    <PopoverContent align="start" flush aria-label={label}
      className="w-(--radix-popover-trigger-width) min-w-56 max-h-(--radix-popover-content-available-height) overflow-hidden">
      <Command shouldFilter={false} defaultValue={value && visible.includes(value) ? value : undefined} className="gap-1">
        <CommandInput aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={search} onValueChange={filter} />
        <CommandList key={search} onScroll={event => {
          const list = event.currentTarget
          if (limit < matches.length && list.scrollHeight - list.scrollTop - list.clientHeight < 120) {
            setLimit(limit + batchSize)
          }
        }}>
          <CommandEmpty>{emptyMessage}</CommandEmpty>
          {visible.map(key =>
            <CommandItem key={key} value={key} data-checked={key === value}
              className="rounded-md py-1 pl-1.5 break-words data-selected:bg-accent"
              onSelect={() => {
                setOpen(false)
                onValueChange(key)
              }}>
              {labels?.get(key) ?? key}
            </CommandItem>)}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
}
