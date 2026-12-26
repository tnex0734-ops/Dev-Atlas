import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Check,
  Clock,
  Copy,
  Pencil,
  X,
  Plus,
  Kanban,
  AlertTriangle,
  User,
  Calendar,
} from 'lucide-react';
import { MeetingActionItem, ProjectMeeting } from '../../types';
import { copyTextToClipboard } from './meetingUiHelpers';
import { formatSectionAsText } from '../../services/meetingExportService';

interface ActionItemsTabProps {
  meeting: ProjectMeeting;
  onToggleDone: (actionId: string, done: boolean) => void;
  onUpdateAction: (actionId: string, updates: Partial<MeetingActionItem>) => void;
  onAddAction: (action: Omit<MeetingActionItem, 'id'>) => void;
  onJumpToSegment: (segmentId: string) => void;
  onOpenTasks: () => void;
  onCopySuccess: (msg: string) => void;
}

type CategoryFilter = 'all' | 'assigned' | 'suggested' | 'unassigned' | 'needs-clarification';

const CATEGORY_LABELS: Record<Exclude<CategoryFilter, 'all'>, string> = {
  assigned: 'Assigned',
  suggested: 'Suggested',
  unassigned: 'Unassigned',
  'needs-clarification': 'Needs Clarification',
};

export const ActionItemsTab: React.FC<ActionItemsTabProps> = ({
  meeting,
  onToggleDone,
  onUpdateAction,
  onAddAction,
  onJumpToSegment,
  onOpenTasks,
  onCopySuccess,
}) => {
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftOwner, setDraftOwner] = useState('');
  const [draftDue, setDraftDue] = useState('');
  const [draftPriority, setDraftPriority] = useState<'' | 'P0' | 'P1' | 'P2'>('');
  const [draftCategory, setDraftCategory] = useState<NonNullable<MeetingActionItem['category']>>('assigned');
  const [draftStatus, setDraftStatus] = useState<NonNullable<MeetingActionItem['status']>>('open');

  const [isAdding, setIsAdding] = useState(false);
  const [newText, setNewText] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newDue, setNewDue] = useState('');

  const items = meeting.actionItems || [];

  const getCategory = (item: MeetingActionItem): NonNullable<MeetingActionItem['category']> => {
    if (item.category) return item.category;
    if (!item.owner || item.owner.toLowerCase() === 'unassigned') return 'unassigned';
    return 'assigned';
  };

  const counts = useMemo(() => {
    const c = { assigned: 0, suggested: 0, unassigned: 0, 'needs-clarification': 0 };
    items.forEach((it) => {
      c[getCategory(it)]++;
    });
    return c;
  }, [items]);

  const filtered = useMemo(() => {
    if (catFilter === 'all') return items;
    return items.filter((it) => getCategory(it) === catFilter);
  }, [items, catFilter]);

  const startEdit = (item: MeetingActionItem) => {
    setEditingId(item.id);
    setDraftText(item.text);
    setDraftOwner(item.owner === 'Unassigned' ? '' : item.owner);
    setDraftDue(item.dueDate || '');
    setDraftPriority(item.priority || '');
    setDraftCategory(getCategory(item));
    setDraftStatus(item.status || (item.done ? 'done' : 'open'));
  };

  const saveEdit = (itemId: string) => {
    if (!draftText.trim()) return;
    const ownerClean = draftOwner.trim() || 'Unassigned';
    onUpdateAction(itemId, {
      text: draftText.trim(),
      owner: ownerClean,
      ownerExplicit: ownerClean !== 'Unassigned',
      dueDate: draftDue.trim() || undefined,
      priority: draftPriority || undefined,
      category: ownerClean === 'Unassigned' && draftCategory === 'assigned' ? 'unassigned' : draftCategory,
      status: draftStatus,
      done: draftStatus === 'done',
      humanEdited: true,
    });
    setEditingId(null);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    const ownerClean = newOwner.trim() || 'Unassigned';
    onAddAction({
      text: newText.trim(),
      owner: ownerClean,
      ownerExplicit: ownerClean !== 'Unassigned',
      dueDate: newDue.trim() || undefined,
      category: ownerClean === 'Unassigned' ? 'unassigned' : 'assigned',
      status: 'open',
      done: false,
      humanEdited: true,
    });
    setNewText('');
    setNewOwner('');
    setNewDue('');
    setIsAdding(false);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#EBE5DC] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
              catFilter === 'all'
                ? 'bg-[#18181b] text-white border-[#18181b]'
                : 'bg-[#FAF7F2] text-[#52525b] border-[#EBE5DC]'
            }`}
          >
            All ({items.length})
          </button>
          {(Object.keys(CATEGORY_LABELS) as Array<Exclude<CategoryFilter, 'all'>>).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setCatFilter(key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                catFilter === key
                  ? 'bg-[#18181b] text-white border-[#18181b]'
                  : 'bg-[#FAF7F2] text-[#52525b] border-[#EBE5DC]'
              }`}
            >
              {CATEGORY_LABELS[key]} ({counts[key]})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(formatSectionAsText(meeting, 'action-items'));
              if (ok) onCopySuccess('Copied action items section');
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#52525b] hover:text-[#18181b] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy
          </button>
          <button
            type="button"
            onClick={() => setIsAdding((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#18181b] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[#FF6039] hover:text-[#161616] transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add action
          </button>
        </div>
      </div>

      {/* Add new action form */}
      {isAdding && (
        <form onSubmit={handleAdd} className="rounded-xl border border-[#FFD6CC] bg-[#FFF9F6] p-4 space-y-3">
          <div className="text-xs font-bold text-[#18181b]">Add Action Item</div>
          <input
            type="text"
            required
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Describe the task..."
            className="w-full rounded-lg border border-[#EBE5DC] bg-white px-3 py-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              placeholder="Owner (leave blank for Unassigned)"
              className="rounded-lg border border-[#EBE5DC] bg-white px-3 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            />
            <input
              type="text"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              placeholder="Due date (optional)"
              className="rounded-lg border border-[#EBE5DC] bg-white px-3 py-1.5 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="rounded-lg border border-[#EBE5DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#52525b] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#FF6039] text-[#161616] px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              Save Action Item
            </button>
          </div>
        </form>
      )}

      <p className="text-xs text-[#52525b] px-1">
        Owners, due dates, and priorities are displayed <strong className="text-[#18181b]">only when explicitly stated</strong> in the transcript or edited by a human reviewer.
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-10 text-center space-y-2">
          <CheckCircle2 className="h-8 w-8 text-[#52525b] mx-auto" />
          <h3 className="text-sm font-semibold text-[#18181b]">No action items here</h3>
          <p className="text-xs text-[#52525b]">Try switching the category filter or add an action item manually.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const category = getCategory(item);
            const isEditing = editingId === item.id;
            const isUnassigned = !item.owner || item.owner.toLowerCase() === 'unassigned';

            const catBadge =
              category === 'assigned'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : category === 'suggested'
                ? 'bg-sky-50 text-sky-800 border-sky-200'
                : category === 'needs-clarification'
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-zinc-100 text-zinc-700 border-zinc-300';

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 transition-colors ${
                  item.done
                    ? 'border-emerald-200 bg-emerald-50/30'
                    : 'border-[#EBE5DC] bg-white'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      className="w-full rounded-lg border border-[#EBE5DC] px-3 py-1.5 text-sm text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <input
                        type="text"
                        value={draftOwner}
                        onChange={(e) => setDraftOwner(e.target.value)}
                        placeholder="Owner (or blank)"
                        className="rounded-lg border border-[#EBE5DC] px-2.5 py-1.5 text-xs focus:border-[#FF6039] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={draftDue}
                        onChange={(e) => setDraftDue(e.target.value)}
                        placeholder="Due date"
                        className="rounded-lg border border-[#EBE5DC] px-2.5 py-1.5 text-xs focus:border-[#FF6039] focus:outline-none"
                      />
                      <select
                        value={draftPriority}
                        onChange={(e) => setDraftPriority(e.target.value as '' | 'P0' | 'P1' | 'P2')}
                        className="rounded-lg border border-[#EBE5DC] px-2 py-1.5 text-xs focus:border-[#FF6039] focus:outline-none"
                      >
                        <option value="">No priority</option>
                        <option value="P0">P0</option>
                        <option value="P1">P1</option>
                        <option value="P2">P2</option>
                      </select>
                      <select
                        value={draftCategory}
                        onChange={(e) => setDraftCategory(e.target.value as NonNullable<MeetingActionItem['category']>)}
                        className="rounded-lg border border-[#EBE5DC] px-2 py-1.5 text-xs focus:border-[#FF6039] focus:outline-none"
                      >
                        <option value="assigned">Assigned</option>
                        <option value="suggested">Suggested</option>
                        <option value="unassigned">Unassigned</option>
                        <option value="needs-clarification">Needs Clarification</option>
                      </select>
                      <select
                        value={draftStatus}
                        onChange={(e) => setDraftStatus(e.target.value as NonNullable<MeetingActionItem['status']>)}
                        className="rounded-lg border border-[#EBE5DC] px-2 py-1.5 text-xs focus:border-[#FF6039] focus:outline-none"
                      >
                        <option value="open">Open</option>
                        <option value="in-progress">In Progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="done">Done</option>
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#EBE5DC] px-3 py-1.5 text-xs font-semibold text-[#52525b] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#18181b] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleDone(item.id, !item.done)}
                        className={`mt-0.5 h-5 w-5 rounded flex items-center justify-center border shrink-0 transition-colors cursor-pointer ${
                          item.done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-[#a1a1aa] hover:border-[#FF6039]'
                        }`}
                        aria-label={`Mark "${item.text}" as ${item.done ? 'open' : 'done'}`}
                      >
                        {item.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </button>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${catBadge}`}>
                            {CATEGORY_LABELS[category]}
                          </span>
                          {item.priority && (
                            <span
                              className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                item.priority === 'P0'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : item.priority === 'P1'
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                              }`}
                            >
                              {item.priority}
                            </span>
                          )}
                          {item.status === 'blocked' && (
                            <span className="font-mono text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                              BLOCKED
                            </span>
                          )}
                          {item.status === 'in-progress' && (
                            <span className="font-mono text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                              IN PROGRESS
                            </span>
                          )}
                        </div>

                        <p className={`text-sm font-medium leading-relaxed ${item.done ? 'line-through text-[#52525b]' : 'text-[#18181b]'}`}>
                          {item.text}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52525b]">
                          <span className="inline-flex items-center gap-1">
                            {isUnassigned ? (
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                            ) : (
                              <User className="h-3.5 w-3.5 text-[#52525b]" />
                            )}
                            <strong className={isUnassigned ? 'text-amber-900' : 'text-[#18181b]'}>
                              {isUnassigned ? 'Unassigned' : item.owner}
                            </strong>
                            {item.role && !isUnassigned && (
                              <span className="text-[#52525b]">({item.role})</span>
                            )}
                          </span>

                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-[#52525b]" />
                            {item.dueDate ? (
                              <span className="text-[#18181b] font-medium tabular-nums">{item.dueDate}</span>
                            ) : (
                              <span className="text-[#52525b] italic">Due: Not specified</span>
                            )}
                          </span>

                          {item.linkedTaskCode && (
                            <button
                              type="button"
                              onClick={onOpenTasks}
                              className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#C2410C] hover:underline cursor-pointer"
                            >
                              <Kanban className="h-3 w-3" />
                              {item.linkedTaskCode}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.timestamp && item.sourceSegmentIds?.[0] && (
                        <button
                          type="button"
                          onClick={() => onJumpToSegment(item.sourceSegmentIds![0])}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#C2410C] bg-[#FFF8F5] border border-[#FFD6CC] px-2 py-0.5 rounded hover:bg-[#FFF0EC] cursor-pointer"
                          title="Jump to source transcript segment"
                        >
                          <Clock className="h-3 w-3" />
                          {item.timestamp}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="p-1.5 rounded-lg text-[#52525b] hover:text-[#18181b] hover:bg-[#FAF7F2] cursor-pointer"
                        title="Edit owner, due date, or status"
                        aria-label={`Edit action item ${item.text}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
