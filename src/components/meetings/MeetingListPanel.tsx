import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Users,
  Search,
  CheckCircle2,
  Scale,
  ArrowUpRight,
  Trash2,
  X,
  FileText,
  SlidersHorizontal,
  Info,
} from 'lucide-react';
import { MeetingProcessingStatus, MeetingType, ProjectMeeting, RoleType } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import {
  MEETING_TYPES,
  PROCESSING_STATUS_OPTIONS,
  getProcessingStatusVariant,
  getSpeakerInitials,
  parseMeetingDateMs,
  toIsoDateInput,
} from './meetingUiHelpers';

interface MeetingListPanelProps {
  meetings: ProjectMeeting[];
  activeRole?: RoleType;
  onSelectMeeting: (meetingId: string) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onOpenCreate: () => void;
  hasLiveMeetingConnector: boolean;
}

type SortOption = 'recent' | 'oldest' | 'most-actions' | 'duration';

const ROLE_LABELS: Record<RoleType, string> = {
  all: 'All',
  pm: 'Product',
  designer: 'Designer',
  dev: 'Developer',
  qa: 'QA & Security',
  ops: 'Operations',
  memory: 'Memory',
  hr: 'HR',
};

export function meetingMatchesRole(meeting: ProjectMeeting, role: RoleType): boolean {
  if (role === 'all') return true;
  if (meeting.roles && meeting.roles.length > 0) {
    return meeting.roles.includes(role);
  }
  return meeting.roleTag === role;
}

export const MeetingListPanel: React.FC<MeetingListPanelProps> = ({
  meetings,
  activeRole = 'all',
  onSelectMeeting,
  onDeleteMeeting,
  onOpenCreate,
  hasLiveMeetingConnector,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [participantFilter, setParticipantFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | MeetingType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MeetingProcessingStatus>('all');
  const [showAllRoles, setShowAllRoles] = useState<boolean>(activeRole === 'all');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  React.useEffect(() => {
    setShowAllRoles(activeRole === 'all');
  }, [activeRole]);

  const allParticipants = useMemo(() => {
    const set = new Set<string>();
    meetings.forEach((m) => m.attendees.forEach((a) => set.add(a.name)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [meetings]);

  const roleRelevantCount = useMemo(
    () => meetings.filter((m) => meetingMatchesRole(m, activeRole)).length,
    [meetings, activeRole]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    Boolean(dateFilter) ||
    participantFilter !== 'all' ||
    typeFilter !== 'all' ||
    statusFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setDateFilter('');
    setParticipantFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
  };

  const filteredMeetings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = meetings.filter((m) => {
      if (activeRole !== 'all' && !showAllRoles && !meetingMatchesRole(m, activeRole)) {
        return false;
      }
      const mStatus: MeetingProcessingStatus =
        m.processingStatus || (m.intelligenceReport ? 'Analyzed' : 'Needs Review');
      const mType: MeetingType = m.meetingType || 'General';

      if (q) {
        const haystack = [
          m.title,
          m.meetingCode,
          m.summary,
          m.description || '',
          m.projectOrTeam || '',
          mType,
          ...m.attendees.map((a) => `${a.name} ${a.role}`),
          ...(m.transcriptSegments || []).map((s) => `${s.topic || ''} ${s.stance || ''} ${s.content}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (dateFilter) {
        if (toIsoDateInput(m.date) !== dateFilter) return false;
      }

      if (participantFilter !== 'all') {
        if (!m.attendees.some((a) => a.name === participantFilter)) return false;
      }

      if (typeFilter !== 'all' && mType !== typeFilter) return false;
      if (statusFilter !== 'all' && mStatus !== statusFilter) return false;

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return parseMeetingDateMs(a.date) - parseMeetingDateMs(b.date);
      }
      if (sortBy === 'most-actions') {
        return b.actionItems.length - a.actionItems.length;
      }
      if (sortBy === 'duration') {
        return b.durationMinutes - a.durationMinutes;
      }
      // default: most recent
      const diff = parseMeetingDateMs(b.date) - parseMeetingDateMs(a.date);
      if (diff !== 0) return diff;
      return b.meetingCode.localeCompare(a.meetingCode);
    });
  }, [meetings, activeRole, showAllRoles, searchQuery, dateFilter, participantFilter, typeFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-5">
      {/* Honest capability banner — never claim live Zoom/Meet/Teams/audio transcription */}
      <div className="rounded-xl border border-[#EBE5DC] bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#52525b]">
        <div className="flex items-start sm:items-center gap-2.5">
          <Info className="h-4 w-4 text-[#FF6039] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong className="text-[#18181b]">Transcript Input Mode:</strong>{' '}
            {hasLiveMeetingConnector
              ? 'Local connector configuration is enabled, but live OAuth sync for Zoom, Google Meet, Microsoft Teams, and audio diarization are not active in this build. Use pasted or uploaded transcripts for accurate analysis.'
              : 'Live Zoom, Google Meet, Microsoft Teams sync and audio transcription are not configured. Paste a transcript or upload a .txt, .md, .vtt, .srt, or .json file.'}
          </span>
        </div>
        <button
          onClick={onOpenCreate}
          className="text-xs font-bold text-[#C2410C] hover:underline shrink-0 self-start sm:self-auto cursor-pointer"
        >
          Import Transcript →
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-xl border border-[#EBE5DC] bg-white p-4 space-y-3 shadow-2xs">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#52525b]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, summaries, transcript content, participants..."
              aria-label="Search meetings"
              className="w-full rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] pl-9 pr-3 py-2 text-sm text-[#18181b] placeholder-[#52525b] focus:border-[#FF6039] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#52525b]" />
            <label htmlFor="meeting-sort" className="text-xs font-semibold text-[#52525b] sr-only">
              Sort meetings
            </label>
            <select
              id="meeting-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#18181b] focus:border-[#FF6039] focus:bg-white focus:outline-none"
            >
              <option value="recent">Sort: Most recent</option>
              <option value="oldest">Sort: Oldest first</option>
              <option value="most-actions">Sort: Most action items</option>
              <option value="duration">Sort: Longest duration</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#f3efe8]">
          <div>
            <label htmlFor="filter-date" className="type-label block text-[11px] font-mono font-semibold uppercase text-[#52525b] mb-1">
              Date
            </label>
            <input
              id="filter-date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-participant" className="type-label block text-[11px] font-mono font-semibold uppercase text-[#52525b] mb-1">
              Participant
            </label>
            <select
              id="filter-participant"
              value={participantFilter}
              onChange={(e) => setParticipantFilter(e.target.value)}
              className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            >
              <option value="all">All participants ({allParticipants.length})</option>
              {allParticipants.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-type" className="type-label block text-[11px] font-mono font-semibold uppercase text-[#52525b] mb-1">
              Meeting Type
            </label>
            <select
              id="filter-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | MeetingType)}
              className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            >
              <option value="all">All types</option>
              {MEETING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-status" className="type-label block text-[11px] font-mono font-semibold uppercase text-[#52525b] mb-1">
              Processing Status
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | MeetingProcessingStatus)}
              className="w-full rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            >
              <option value="all">All statuses</option>
              {PROCESSING_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525b] pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Showing <strong className="text-[#18181b]">{filteredMeetings.length}</strong> of{' '}
              {meetings.length} meeting{meetings.length === 1 ? '' : 's'}
            </span>
            {activeRole !== 'all' && (
              <button
                type="button"
                onClick={() => setShowAllRoles((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD6CC] bg-[#FFF0EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C] hover:bg-[#FFE5DD] cursor-pointer"
              >
                <span>
                  {showAllRoles
                    ? `Filter to ${ROLE_LABELS[activeRole]} (${roleRelevantCount})`
                    : `${ROLE_LABELS[activeRole]} filter active — Show all (${meetings.length})`}
                </span>
              </button>
            )}
          </div>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline cursor-pointer"
            >
              <X className="h-3 w-3" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Meetings List */}
      {filteredMeetings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-12 text-center space-y-3">
          <Calendar className="h-9 w-9 text-[#52525b] mx-auto" />
          <div>
            <h3 className="text-base font-bold text-[#18181b]">
              {meetings.length === 0 ? 'No meetings recorded yet' : 'No meetings match these filters'}
            </h3>
            <p className="text-xs text-[#52525b] mt-1 max-w-md mx-auto">
              {meetings.length === 0
                ? 'Create a meeting record or import a transcript to generate speaker-attributed insights, decisions, and action items.'
                : 'Try adjusting your search keywords, date, participant, type, or processing status.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            {hasActiveFilters && (
              <button onClick={clearFilters} className="btn-secondary-dark text-xs">
                Reset Filters
              </button>
            )}
            <button onClick={onOpenCreate} className="btn-primary-orange text-xs">
              Create / Import Meeting
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMeetings.map((meeting) => {
            const procStatus: MeetingProcessingStatus =
              meeting.processingStatus || (meeting.intelligenceReport ? 'Analyzed' : 'Needs Review');
            const confirmedDecisions = meeting.decisions.filter(
              (d) => !d.decisionStatus || d.decisionStatus === 'confirmed'
            ).length;
            const proposedDecisions = meeting.decisions.filter(
              (d) => d.decisionStatus === 'proposed'
            ).length;
            const doneActions = meeting.actionItems.filter((a) => a.done).length;
            const hasTranscript =
              Boolean(meeting.transcriptSegments && meeting.transcriptSegments.length > 0) ||
              Boolean(meeting.transcriptSource?.rawText?.trim());

            return (
              <article
                key={meeting.id}
                onClick={() => onSelectMeeting(meeting.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectMeeting(meeting.id);
                  }
                }}
                role="button"
                tabIndex={0}
                className="group rounded-xl border border-[#EBE5DC] bg-white p-5 hover:border-[#FF6039]/60 hover:shadow-[0px_4px_16px_rgba(24,24,27,0.06)] transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-[#FF6039]"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  {/* Left: Core Info */}
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#18181b] bg-[#FAF7F2] border border-[#EBE5DC] px-2 py-0.5 rounded-md">
                        {meeting.meetingCode}
                      </span>
                      {meeting.isDemoData && (
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300">
                          {meeting.demoLabel || 'DEMO DATA'}
                        </span>
                      )}
                      <StatusBadge
                        label={procStatus}
                        variant={getProcessingStatusVariant(procStatus)}
                        size="sm"
                      />
                      <span className="text-[11px] font-medium text-[#52525b] bg-[#FAF7F2] border border-[#EBE5DC] px-2 py-0.5 rounded-md">
                        {meeting.meetingType || 'General'}
                      </span>
                      {hasTranscript && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
                          <FileText className="h-3 w-3" />
                          {meeting.transcriptSegments?.length || 0} segments
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="type-card-title text-base sm:text-lg font-semibold text-[#18181b] group-hover:text-[#C2410C] transition-colors">
                        {meeting.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52525b] tabular-nums">
                        <span className="inline-flex items-center gap-1 font-medium text-[#18181b]">
                          <Calendar className="h-3.5 w-3.5 text-[#52525b]" />
                          {meeting.date}
                          {meeting.time ? ` • ${meeting.time}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#52525b]" />
                          {meeting.durationMinutes > 0 ? `${meeting.durationMinutes} min` : 'Duration N/A'}
                        </span>
                        {meeting.projectOrTeam && (
                          <span className="text-[#52525b]">{meeting.projectOrTeam}</span>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-[#52525b] leading-relaxed line-clamp-2 max-w-3xl">
                      {meeting.intelligenceReport?.executiveSummary.overviewParagraph || meeting.summary}
                    </p>

                    {/* Participants row */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#52525b]">
                        <Users className="h-3.5 w-3.5 text-[#52525b]" />
                        {meeting.attendees.length} participant{meeting.attendees.length === 1 ? '' : 's'}:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {meeting.attendees.slice(0, 5).map((person, idx) => (
                          <span
                            key={`${meeting.id}-p-${idx}`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] border border-[#EBE5DC] pl-1 pr-2 py-0.5 text-[11px] text-[#18181b]"
                            title={person.role}
                          >
                            <span className="h-4 w-4 rounded-full bg-[#18181b] text-white flex items-center justify-center text-[9px] font-bold">
                              {getSpeakerInitials(person.name)}
                            </span>
                            <span className="font-medium">{person.name}</span>
                          </span>
                        ))}
                        {meeting.attendees.length > 5 && (
                          <span className="text-[11px] font-mono text-[#52525b]">
                            +{meeting.attendees.length - 5} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Grounded Counts & Actions */}
                  <div className="flex lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 lg:min-w-[190px] pt-3 lg:pt-0 border-t lg:border-t-0 border-[#f3efe8]">
                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <div className="text-left lg:text-right">
                        <div className="inline-flex items-center gap-1 font-mono font-bold text-[#18181b]">
                          <Scale className="h-3.5 w-3.5 text-[#C2410C]" />
                          {confirmedDecisions}
                        </div>
                        <div className="text-[11px] text-[#52525b]">
                          Decision{confirmedDecisions === 1 ? '' : 's'}
                          {proposedDecisions > 0 ? ` (+${proposedDecisions} prop.)` : ''}
                        </div>
                      </div>
                      <div className="h-6 w-px bg-[#EBE5DC]" />
                      <div className="text-left lg:text-right">
                        <div className="inline-flex items-center gap-1 font-mono font-bold text-[#18181b]">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                          {meeting.actionItems.length}
                        </div>
                        <div className="text-[11px] text-[#52525b]">
                          Action{meeting.actionItems.length === 1 ? '' : 's'} ({doneActions} done)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Delete meeting ${meeting.meetingCode} ("${meeting.title}")?`)) {
                            onDeleteMeeting(meeting.id);
                          }
                        }}
                        className="p-2 rounded-lg text-[#52525b] hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                        title={`Delete ${meeting.meetingCode}`}
                        aria-label={`Delete meeting ${meeting.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#18181b] text-white px-3 py-1.5 text-xs font-semibold group-hover:bg-[#FF6039] group-hover:text-[#161616] transition-colors">
                        Open Meeting
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
