import React from 'react';
import { Users, Clock, MessageSquare, Lightbulb, AlertTriangle, Scale, CheckCircle2 } from 'lucide-react';
import { ProjectMeeting } from '../../types';
import { getSpeakerInitials, getSpeakerStyle } from './meetingUiHelpers';

interface SpeakersTabProps {
  meeting: ProjectMeeting;
  onJumpToSegment: (segmentId: string) => void;
}

export const SpeakersTab: React.FC<SpeakersTabProps> = ({ meeting, onJumpToSegment }) => {
  const contributions = meeting.intelligenceReport?.speakerContributions || [];
  const speakerOrder = contributions.map((c) => c.speakerId);

  if (contributions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-10 text-center space-y-2">
        <Users className="h-9 w-9 text-[#52525b] mx-auto" />
        <h3 className="type-card-title text-base font-semibold text-[#18181b]">No speaker-wise breakdown yet</h3>
        <p className="text-xs sm:text-sm text-[#52525b] max-w-md mx-auto">
          Run Meeting Intelligence analysis on a transcript with speaker labels to see what each participant discussed, proposed, raised, supported, and accepted.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Grounded Participation Overview Bar (real word count / segment counts only) */}
      <div className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="type-card-title text-base font-semibold text-[#18181b]">Participation Share (from transcript word count)</h3>
            <p className="text-xs text-[#52525b] mt-0.5">
              Computed strictly from preserved transcript segments — excludes silence or unrecorded remarks.
            </p>
          </div>
          <span className="font-mono text-xs text-[#52525b] tabular-nums">
            {contributions.length} speaker label{contributions.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F3EFE8]">
          {contributions.map((sc) => {
            const style = getSpeakerStyle(sc.speakerId, speakerOrder);
            return (
              <div
                key={`bar-${sc.speakerId}`}
                className={`${style.barColor} transition-all`}
                style={{ width: `${Math.max(sc.sharePercent, 2)}%` }}
                title={`${sc.speakerName}: ${sc.sharePercent}% (${sc.wordCount} words, ${sc.segmentCount} segments)`}
              />
            );
          })}
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
          {contributions.map((sc) => {
            const style = getSpeakerStyle(sc.speakerId, speakerOrder);
            return (
              <div key={`leg-${sc.speakerId}`} className="inline-flex items-center gap-1.5 text-[#52525b]">
                <span className={`h-2.5 w-2.5 rounded-sm ${style.barColor}`} />
                <strong className="text-[#18181b]">{sc.speakerName}</strong>
                <span className="font-mono text-[11px]">
                  {sc.sharePercent}% ({sc.segmentCount} seg)
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Speaker Detailed Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {contributions.map((sc) => {
          const style = getSpeakerStyle(sc.speakerId, speakerOrder);
          const isUnknown = sc.speakerId.includes('unknown') || /^spk-speaker-\d+$/.test(sc.speakerId);

          const renderSection = (
            title: string,
            icon: React.ReactNode,
            items: string[],
            emptyNote: string
          ) => (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#52525b]">
                {icon}
                <span>{title}</span>
              </div>
              {items.length > 0 ? (
                <ul className="space-y-1 text-xs text-[#27272a] leading-relaxed">
                  {items.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-[#52525b] mt-0.5">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#52525b] italic">{emptyNote}</p>
              )}
            </div>
          );

          return (
            <section
              key={sc.speakerId}
              className={`rounded-xl border border-[#EBE5DC] border-l-4 ${style.border} bg-white p-5 space-y-4`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#f3efe8] pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${style.avatarBg} ${style.avatarText}`}
                  >
                    {getSpeakerInitials(sc.speakerName)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-base font-bold text-[#18181b]">{sc.speakerName}</h4>
                      {isUnknown && (
                        <span className="text-[10px] font-mono font-semibold text-zinc-600 bg-zinc-100 border border-zinc-300 px-1.5 py-0.5 rounded">
                          Unidentified
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#52525b]">
                      {sc.speakerRole || 'Role not specified in transcript'}
                    </p>
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-[#52525b] shrink-0">
                  <div className="font-bold text-[#18181b]">{sc.sharePercent}% share</div>
                  <div>{sc.segmentCount} segments • {sc.wordCount} words</div>
                </div>
              </div>

              <div className="space-y-3.5">
                {renderSection(
                  'What They Discussed',
                  <MessageSquare className="h-3.5 w-3.5 text-[#52525b]" />,
                  sc.discussed,
                  'No attributed remarks recorded.'
                )}

                {renderSection(
                  'Suggestions & Proposals',
                  <Lightbulb className="h-3.5 w-3.5 text-sky-700" />,
                  sc.suggestions,
                  'No explicit suggestions detected in transcript.'
                )}

                {renderSection(
                  'Concerns Raised',
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />,
                  sc.concerns,
                  'No explicit concerns detected in transcript.'
                )}

                {renderSection(
                  'Decisions & Proposals Involved',
                  <Scale className="h-3.5 w-3.5 text-[#C2410C]" />,
                  sc.supportedDecisions,
                  'Not directly linked to a decision statement.'
                )}

                {renderSection(
                  'Explicitly Accepted Responsibilities',
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />,
                  sc.acceptedResponsibilities,
                  'No responsibilities explicitly accepted in transcript.'
                )}
              </div>

              {/* Source Timestamp Navigation */}
              {sc.sourceSegmentIds.length > 0 && (
                <div className="pt-3 border-t border-[#f3efe8] flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase text-[#52525b] mr-1">
                    <Clock className="h-3 w-3" />
                    Source:
                  </span>
                  {sc.sourceSegmentIds.map((segId, idx) => (
                    <button
                      key={segId}
                      type="button"
                      onClick={() => onJumpToSegment(segId)}
                      className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#EBE5DC] text-[#52525b] hover:border-[#FF6039] hover:text-[#C2410C] cursor-pointer"
                    >
                      {sc.timestamps[idx] || segId}
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
