// Shared visual and formatting helpers for Meetings & Meeting Intelligence UI.
// Palette harmonizes with DevAtlas's warm #FAF7F2 / #EBE5DC / #FF6039 / #18181b design system.

import { MeetingProcessingStatus, MeetingType } from '../../types';

export interface SpeakerStyle {
  border: string;
  bgSoft: string;
  avatarBg: string;
  avatarText: string;
  chipActive: string;
  barColor: string;
  textAccent: string;
}

const SPEAKER_PALETTES: SpeakerStyle[] = [
  {
    border: 'border-l-[#FF6039]',
    bgSoft: 'bg-[#FFF9F6]',
    avatarBg: 'bg-[#FF6039]',
    avatarText: 'text-[#161616]',
    chipActive: 'bg-[#FF6039] text-[#161616] border-[#FF6039]',
    barColor: 'bg-[#FF6039]',
    textAccent: 'text-[#C2410C]',
  },
  {
    border: 'border-l-slate-700',
    bgSoft: 'bg-slate-50/70',
    avatarBg: 'bg-slate-800',
    avatarText: 'text-white',
    chipActive: 'bg-slate-800 text-white border-slate-800',
    barColor: 'bg-slate-700',
    textAccent: 'text-slate-800',
  },
  {
    border: 'border-l-teal-700',
    bgSoft: 'bg-teal-50/50',
    avatarBg: 'bg-teal-700',
    avatarText: 'text-white',
    chipActive: 'bg-teal-700 text-white border-teal-700',
    barColor: 'bg-teal-600',
    textAccent: 'text-teal-800',
  },
  {
    border: 'border-l-indigo-700',
    bgSoft: 'bg-indigo-50/50',
    avatarBg: 'bg-indigo-700',
    avatarText: 'text-white',
    chipActive: 'bg-indigo-700 text-white border-indigo-700',
    barColor: 'bg-indigo-600',
    textAccent: 'text-indigo-800',
  },
  {
    border: 'border-l-amber-700',
    bgSoft: 'bg-amber-50/50',
    avatarBg: 'bg-amber-700',
    avatarText: 'text-white',
    chipActive: 'bg-amber-700 text-white border-amber-700',
    barColor: 'bg-amber-600',
    textAccent: 'text-amber-900',
  },
  {
    border: 'border-l-rose-700',
    bgSoft: 'bg-rose-50/40',
    avatarBg: 'bg-rose-700',
    avatarText: 'text-white',
    chipActive: 'bg-rose-700 text-white border-rose-700',
    barColor: 'bg-rose-600',
    textAccent: 'text-rose-800',
  },
];

const UNKNOWN_SPEAKER_STYLE: SpeakerStyle = {
  border: 'border-l-zinc-400',
  bgSoft: 'bg-zinc-50',
  avatarBg: 'bg-zinc-500',
  avatarText: 'text-white',
  chipActive: 'bg-zinc-700 text-white border-zinc-700',
  barColor: 'bg-zinc-400',
  textAccent: 'text-zinc-700',
};

export function getSpeakerStyle(speakerId: string, speakerOrder: string[]): SpeakerStyle {
  if (speakerId.includes('unknown') || /^spk-speaker-\d+$/.test(speakerId)) {
    return UNKNOWN_SPEAKER_STYLE;
  }
  const idx = speakerOrder.indexOf(speakerId);
  if (idx >= 0) {
    return SPEAKER_PALETTES[idx % SPEAKER_PALETTES.length];
  }
  let hash = 0;
  for (let i = 0; i < speakerId.length; i++) {
    hash = (hash * 31 + speakerId.charCodeAt(i)) >>> 0;
  }
  return SPEAKER_PALETTES[hash % SPEAKER_PALETTES.length];
}

export function getSpeakerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (/^(unknown|speaker\s+\d+)/i.test(name)) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const MEETING_TYPES: MeetingType[] = [
  'Sprint Sync',
  'Architecture Review',
  'Design Review',
  'Product Planning',
  'QA & Triage',
  'Incident Postmortem',
  'Stakeholder Sync',
  'General',
];

export const PROCESSING_STATUS_OPTIONS: MeetingProcessingStatus[] = [
  'Analyzed',
  'Needs Review',
  'Pending Analysis',
  'Processing',
  'Draft',
  'Failed',
];

export function getProcessingStatusVariant(
  status: MeetingProcessingStatus
): 'green' | 'amber' | 'orange' | 'red' | 'blue' | 'neutral' {
  switch (status) {
    case 'Analyzed':
      return 'green';
    case 'Needs Review':
      return 'amber';
    case 'Processing':
      return 'blue';
    case 'Pending Analysis':
      return 'orange';
    case 'Failed':
      return 'red';
    case 'Draft':
    default:
      return 'neutral';
  }
}

export function parseMeetingDateMs(dateStr: string): number {
  if (!dateStr) return 0;
  const parsed = Date.parse(dateStr);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function toIsoDateInput(dateStr: string): string {
  const ms = parseMeetingDateMs(dateStr);
  if (!ms) return '';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatReadableDate(isoOrText: string): string {
  if (!isoOrText) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrText)) {
    const [y, m, d] = isoOrText.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return isoOrText;
}

export function formatDateTime(isoStr: string): string {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
