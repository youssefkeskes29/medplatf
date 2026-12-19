import type { UseQueryResult } from '@tanstack/react-query'
import { Pencil, Plus, Search, Trash2, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { errorMessage } from '../lib/api'
import { Button, EmptyState, ErrorNotice, IconButton, PageHeader, Skeleton } from './ui'

interface Props<T extends { id: number; username: string }> {
  title: string
  intro?: string
  noun: string
  icon: LucideIcon
  query: UseQueryResult<T[]>
  searchText(item: T): string
  renderDetail(item: T): ReactNode
  rowName?(item: T): string
  href?(item: T): string
  /** Narrows the list, for example to one specialty. */
  filter?(item: T): boolean
  toolbar?: ReactNode
  /** Leave these out for a read-only list. */
  onCreate?(): void
  onEdit?(item: T): void
  onDelete?(item: T): void
}

function initials(name: string) {
  const parts = name.replace(/^Dr /, '').split(' ').filter(Boolean)
  return parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)
}

/** The searchable list shared by the patients, doctors and accounts pages. */
export function ResourceList<T extends { id: number; username: string }>({
  title, intro, noun, icon, query, searchText, renderDetail, rowName = (item) => item.username, href, filter, toolbar, onCreate, onEdit, onDelete,
}: Props<T>) {
  const [term, setTerm] = useState('')

  const rows = useMemo(() => {
    const needle = term.trim().toLowerCase()
    return (query.data ?? []).filter((item) =>
      (!needle || searchText(item).toLowerCase().includes(needle)) && (!filter || filter(item)))
  }, [query.data, term, searchText, filter])

  const addButton = onCreate && (
    <Button onClick={onCreate}><Plus aria-hidden className="size-4" /> Add {noun}</Button>
  )

  return (
    <>
      <PageHeader title={title} intro={intro} action={addButton} />

      <div className="relative mb-8 max-w-sm">
        <Search aria-hidden className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-soft" />
        <input
          type="search"
          aria-label={`Search ${title.toLowerCase()}`}
          placeholder="Search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          className="min-h-11 w-full rounded-full border border-line bg-field py-2 pr-4 pl-10 text-sm transition-[border-color,box-shadow] placeholder:text-ink-soft hover:border-ink/40 focus:border-lagoon focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-lagoon)_14%,transparent)] focus:outline-none"
        />
      </div>

      {toolbar}

      {query.isPending && <Skeleton />}
      {query.isError && <ErrorNotice message={errorMessage(query.error)} onRetry={() => query.refetch()} />}
      {query.isSuccess && rows.length === 0 && (
        term ? (
          <EmptyState icon={Search} title={`No ${noun} matches “${term}”`} hint="Check the spelling or clear the search."
            action={<Button tone="quiet" onClick={() => setTerm('')}>Clear search</Button>} />
        ) : (
          <EmptyState icon={icon} title={`No ${noun}s yet`} hint={onCreate ? `Add the first ${noun} to get started.` : 'They will appear here once added.'} action={addButton} />
        )
      )}

      <ul className="divide-y divide-line border-y border-line empty:border-0">
        <AnimatePresence initial={false}>
          {rows.map((item, index) => (
            <motion.li
              key={item.id}
              layout="position"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { delay: Math.min(index * 0.035, 0.3) } }}
              exit={{ opacity: 0, x: -12, transition: { duration: 0.15 } }}
              className="group flex items-center gap-4 py-4 transition-colors duration-300 hover:bg-paper/70 md:px-3"
            >
              <span aria-hidden className="display grid size-11 shrink-0 place-items-center rounded-full border border-line text-lg text-ink uppercase transition-colors duration-300 group-hover:border-lagoon group-hover:bg-lagoon group-hover:text-white">
                {initials(rowName(item))}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15.5px] font-medium">
                  {href ? <Link to={href(item)} className="ink-link">{rowName(item)}</Link> : rowName(item)}
                </p>
                <p className="truncate text-sm text-ink-soft">{renderDetail(item)}</p>
              </div>
              {onEdit && <IconButton label={`Edit ${rowName(item)}`} icon={Pencil} onClick={() => onEdit(item)} />}
              {onDelete && <IconButton label={`Delete ${rowName(item)}`} icon={Trash2} onClick={() => onDelete(item)} />}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </>
  )
}
