'use client'

import type { ClanProfileContract } from '@brawltome/contracts'
import { Search } from 'lucide-react'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui'
import { isOneOf } from '@/lib/is-one-of'
import { timeAgo } from '@/lib/utils'
import { MemberRow } from './MemberRow'
import type { ClanMember, SortKey } from './utils'
import { filterMembers, paginateMembers, SORT_KEYS, sortMembers } from './utils'

interface MemberListProps {
  members: ClanMember[]
  totalClanLifetimeXp: string
  roster: ClanProfileContract['roster']
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  searchTerm: string
  onSearchChange: (value: string) => void
  sortBy: SortKey
  onSortChange: (value: SortKey) => void
}

export function MemberList({
  members,
  totalClanLifetimeXp,
  roster,
  page,
  pageSize,
  onPageChange,
  searchTerm,
  onSearchChange,
  sortBy,
  onSortChange,
}: MemberListProps) {
  const filtered = filterMembers(members, searchTerm)
  const sorted = sortMembers(filtered, sortBy)
  const totalPages = Math.ceil(sorted.length / pageSize)
  const visible = paginateMembers(sorted, page, pageSize)

  const rosterDelayed =
    roster?.checkedAt !== null &&
    roster?.checkedAt !== undefined &&
    roster.lastSuccessAt !== null &&
    new Date(roster.checkedAt).getTime() > new Date(roster.lastSuccessAt).getTime()

  return (
    <div id="members">
      <Card className="bg-card/50 backdrop-blur-xs border-border">
        <CardHeader className="flex flex-col items-stretch justify-between gap-4 space-y-0 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2">
              <span className="text-yellow-500">&#127942;</span> Clan Members
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {roster?.lastSuccessAt
                ? `${rosterDelayed ? 'Roster update delayed. Last updated' : 'Roster updated'} ${timeAgo(roster.lastSuccessAt)}`
                : 'Roster unavailable'}
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground font-bold uppercase">Sort:</span>
              <Select
                value={sortBy}
                onValueChange={(value) => {
                  if (!isOneOf(SORT_KEYS, value)) {
                    return
                  }

                  onSortChange(value)
                  onPageChange(1)
                }}
              >
                <SelectTrigger aria-label="Sort clan members" className="w-[140px] font-bold h-9">
                  <SelectValue placeholder="Sort By" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default" className="cursor-pointer">
                    Clan Rank
                  </SelectItem>
                  <SelectItem value="xp" className="cursor-pointer">
                    XP
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search members..."
                className="pl-8 h-9"
                value={searchTerm}
                onChange={(e) => {
                  onSearchChange(e.target.value)
                  onPageChange(1)
                }}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="w-[60px] font-bold text-center">Rank</TableHead>
                <TableHead className="font-bold">Player</TableHead>
                <TableHead className="text-right font-bold">XP / Lifetime Contribution</TableHead>
                <TableHead className="text-right font-bold hidden sm:table-cell">Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    No members found
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((member) => (
                  <MemberRow key={member.brawlhallaId} member={member} totalClanLifetimeXp={totalClanLifetimeXp} />
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
        {totalPages > 1 && (
          <div className="p-4 border-t border-border flex justify-between items-center bg-muted/20">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
            >
              ← Prev
            </Button>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground font-mono">Page</span>
              <Input
                key={page}
                aria-label="Clan member page"
                defaultValue={page}
                className="h-8 w-16 text-center font-mono"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = Number.parseInt(e.currentTarget.value, 10)

                    if (!Number.isNaN(val) && val >= 1 && val <= totalPages) {
                      onPageChange(val)
                    }
                  }
                }}
              />
              <span className="text-sm text-muted-foreground font-mono">of {totalPages}</span>
            </div>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
              Next →
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}
