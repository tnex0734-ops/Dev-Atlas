import React, { useState } from 'react';
import {
  ArrowDownCircle,
  Check,
  ChevronLeft,
  Disc3,
  Home,
  Library,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Signal,
  Wifi,
} from 'lucide-react';
import { ReviewViewportPreset } from '../../types/expansionTypes';

interface SpotifyMixMobilePreviewProps {
  viewport: ReviewViewportPreset;
}

interface DemoTrack {
  id: string;
  title: string;
  artist: string;
  artStyle: 'wave' | 'sunset' | 'mist' | 'crimson';
}

const DEMO_TRACKS: DemoTrack[] = [
  { id: 't1', title: 'Wanna be yours', artist: 'Arctic Monkeys', artStyle: 'wave' },
  { id: 't2', title: 'Daylight', artist: 'Taylor Swift', artStyle: 'sunset' },
  { id: 't3', title: 'Sweater weather', artist: 'The Neighbourhood', artStyle: 'mist' },
  { id: 't4', title: 'Swim', artist: 'Chase Atlantic', artStyle: 'crimson' },
];

type NavTab = 'home' | 'search' | 'library' | 'mix' | 'create';

function WaveformGraphic({ compact = false }: { compact?: boolean }) {
  const height = compact ? 16 : 62;
  const strokeWidth = compact ? 1.5 : 2.1;
  const bars = compact ? 14 : 32;
  const midY = height / 2;
  const viewW = compact ? 44 : 180;
  const step = viewW / bars;

  const points: string[] = [];
  for (let i = 0; i <= bars; i++) {
    const x = i * step;
    const t = i / bars;
    // Two symmetrical oscillating envelopes peaking near 25% and 75% (AM-style motif)
    const env = Math.abs(Math.sin(t * Math.PI * 2)) * (compact ? 0.4 : 0.44);
    const amp = height * env * (i % 2 === 0 ? 1 : -1);
    points.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${(midY + amp).toFixed(1)}`);
  }

  return (
    <svg
      viewBox={`0 0 ${viewW} ${height}`}
      className={compact ? 'w-full h-full' : 'w-full h-[62px]'}
      fill="none"
      aria-hidden="true"
    >
      <path
        d={points.join(' ')}
        stroke="#FFFFFF"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrackThumbnail({ style }: { style: DemoTrack['artStyle'] }) {
  switch (style) {
    case 'wave':
      return (
        <div className="h-7 w-7 shrink-0 rounded-[4px] bg-[#0B1117] border border-white/10 flex items-center justify-center px-0.5 overflow-hidden">
          <WaveformGraphic compact />
        </div>
      );
    case 'sunset':
      return (
        <div
          className="h-7 w-7 shrink-0 rounded-[4px] border border-white/10 overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, #F6D8BF 0%, #D99B78 46%, #8C5843 100%)',
          }}
        />
      );
    case 'mist':
      return (
        <div
          className="h-7 w-7 shrink-0 rounded-[4px] border border-white/10 overflow-hidden flex items-center justify-center"
          style={{
            background:
              'linear-gradient(180deg, #3A3D40 0%, #1E2022 55%, #0D0E10 100%)',
          }}
        >
          <span className="h-3 w-3 rounded-full border border-white/45" />
        </div>
      );
    case 'crimson':
    default:
      return (
        <div
          className="h-7 w-7 shrink-0 rounded-[4px] border border-white/10 overflow-hidden flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, #7F1D1D 0%, #2A0A0A 52%, #09090B 100%)',
          }}
        >
          <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
        </div>
      );
  }
}

// Interactive faux mobile UI screen matching the user's uploaded dark-green Spotify Mix design.
// Explicitly labelled DEMO PRODUCTION PREVIEW in the surrounding stage — never claimed as live production.
export const SpotifyMixMobilePreview: React.FC<SpotifyMixMobilePreviewProps> = ({ viewport }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [activeTrackId, setActiveTrackId] = useState<string>('t1');
  const [activeTab, setActiveTab] = useState<NavTab>('mix');

  const phoneWidthClass = viewport === 'desktop' ? 'w-[276px]' : 'w-[264px]';

  return (
    <div
      data-testid="spotify-mix-mobile-preview"
      className="h-[520px] flex items-center justify-center rounded-lg border border-[#EBE5DC] bg-[#F3EFE8] px-3 py-2 relative overflow-hidden"
    >
      {/* Subtle honest preview label pinned in the stage corner, off the phone screen */}
      <span className="hidden sm:inline-flex items-center absolute top-2.5 right-2.5 font-mono text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 z-10">
        DEMO PREVIEW
      </span>

      {/* Phone viewport frame */}
      <div
        className={`${phoneWidthClass} h-[498px] rounded-[28px] overflow-hidden border-[3px] border-[#111811] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.45)] flex flex-col select-none relative text-white`}
        style={{
          background:
            'linear-gradient(180deg, #005A05 0%, #013F04 34%, #022003 64%, #030A03 100%)',
        }}
      >
        {/* Top status bar */}
        <div className="shrink-0 flex items-center justify-between px-5 pt-2 pb-1 text-[10px] font-semibold tracking-tight text-white">
          <span className="tabular-nums">9:41</span>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <Signal className="h-3 w-3" strokeWidth={2.2} />
            <Wifi className="h-3 w-3" strokeWidth={2.2} />
            <span className="inline-flex items-center">
              <span className="w-[15px] h-[8px] rounded-[2px] border border-white/85 p-[1px] flex items-center">
                <span className="w-full h-full rounded-[1px] bg-white" />
              </span>
              <span className="w-[1.5px] h-[3.5px] bg-white/80 rounded-r-[1px] ml-[0.5px]" />
            </span>
          </div>
        </div>

        {/* Header bar: Back chevron | Premium pill | Download & overflow */}
        <div className="shrink-0 flex items-center justify-between px-3 py-1">
          <button
            type="button"
            aria-label="Back"
            onClick={(e) => e.stopPropagation()}
            className="p-1 text-white/90 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 bg-gradient-to-r from-[#0E3A1A] via-[#1DB954] to-[#1ED760] border border-[#34D399]/50 shadow-[0_0_16px_rgba(30,215,96,0.35)]">
            <Disc3 className="h-3 w-3 text-[#052E16]" strokeWidth={2.3} aria-hidden="true" />
            <span className="text-[10px] font-semibold text-white tracking-tight">Premium</span>
          </div>

          <div className="flex items-center gap-1 text-white/90">
            <button
              type="button"
              aria-label="Download mix"
              onClick={(e) => e.stopPropagation()}
              className="p-1 hover:text-white cursor-pointer"
            >
              <ArrowDownCircle className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
            <button
              type="button"
              aria-label="More options"
              onClick={(e) => e.stopPropagation()}
              className="p-0.5 hover:text-white cursor-pointer"
            >
              <MoreHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Scrollable interior body */}
        <div className="flex-1 min-h-0 flex flex-col justify-between px-3.5 pt-1 pb-2">
          {/* Hero Playlist Cover Card */}
          <div className="flex flex-col items-center">
            <div className="w-[144px] h-[126px] rounded-[10px] bg-[#0B1117] border border-white/60 shadow-[0_12px_28px_rgba(0,0,0,0.45)] flex flex-col justify-between p-2 relative overflow-hidden">
              <div className="flex items-center">
                <span className="h-4 w-4 rounded-full bg-white text-[#0B1117] flex items-center justify-center">
                  <Disc3 className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>

              <div className="px-0.5 -my-1">
                <WaveformGraphic />
              </div>

              <div className="text-center text-[13px] font-bold tracking-tight text-white">
                Spotify Mix
              </div>
            </div>

            {/* Artist credits */}
            <div className="mt-1.5 text-center text-[8.5px] leading-[1.3] font-medium text-[#1ED760]">
              <div>Arctic Monkeys, Taylor Swift,</div>
              <div>The Neighbourhood and more</div>
            </div>
          </div>

          {/* Made for Tnex 2.0 row + Add button */}
          <div className="space-y-1.5 mt-1">
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.08] border border-white/10 px-2 py-1 text-[9.5px]">
                <span className="h-3.5 w-3.5 rounded-full bg-white text-[#0B1117] flex items-center justify-center shrink-0">
                  <Disc3 className="h-2.5 w-2.5" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <span>
                  <span className="text-[#1ED760] font-semibold">Made for</span>{' '}
                  <span className="text-white font-semibold">Tnex 2.0</span>
                </span>
              </div>

              <button
                type="button"
                aria-label={isSaved ? 'Remove from library' : 'Save playlist'}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSaved((v) => !v);
                }}
                className={`h-5 w-5 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  isSaved ? 'bg-[#1ED760] text-[#052E16]' : 'bg-white text-[#0B1117]'
                }`}
              >
                {isSaved ? (
                  <Check className="h-3 w-3" strokeWidth={2.8} />
                ) : (
                  <Plus className="h-3 w-3" strokeWidth={2.8} />
                )}
              </button>
            </div>

            {/* Subtitle + Green Play FAB */}
            <div className="flex items-center justify-between gap-2">
              <div className="text-[7.5px] leading-[1.3] text-white/70 truncate">
                <span className="text-[#1ED760] font-semibold">Artist</span> recommendations •{' '}
                {isPlaying ? 'Now playing' : '4 tracks'}
              </div>

              <button
                type="button"
                aria-label={isPlaying ? 'Pause Spotify Mix' : 'Play Spotify Mix'}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPlaying((v) => !v);
                }}
                className="shrink-0 h-8 w-8 rounded-full bg-[#1ED760] hover:bg-[#38E174] text-[#071508] flex items-center justify-center shadow-[0_4px_14px_rgba(30,215,96,0.4)] cursor-pointer transition-colors"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current translate-x-[1px]" />
                )}
              </button>
            </div>
          </div>

          {/* 4 Track Rows */}
          <div className="space-y-1.5">
            {DEMO_TRACKS.map((track) => {
              const isActive = track.id === activeTrackId;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTrackId(track.id);
                    setIsPlaying(true);
                  }}
                  className={`w-full flex items-center gap-2 px-2 py-1 rounded-[7px] text-left cursor-pointer transition-colors border ${
                    isActive
                      ? 'bg-[#637466]/65 border-white/25'
                      : 'bg-[#5A675D]/55 border-transparent hover:bg-[#66766A]/65'
                  }`}
                >
                  <TrackThumbnail style={track.artStyle} />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[10.5px] font-semibold leading-[1.2] truncate ${
                        isActive && isPlaying ? 'text-[#1ED760]' : 'text-white'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="text-[8.5px] leading-[1.25] text-white/75 truncate">
                      {track.artist}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom bright-green navigation bar */}
        <nav
          aria-label="Spotify Mix preview navigation"
          className="shrink-0 h-[34px] bg-[#1ED760] text-[#081509] flex items-center justify-around px-2"
        >
          {(
            [
              ['home', 'Home', Home],
              ['search', 'Search', Search],
              ['library', 'Library', Library],
              ['mix', 'Mix', Disc3],
              ['create', 'Create', Plus],
            ] as const
          ).map(([id, label, IconComp]) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              onClick={(e) => {
                e.stopPropagation();
                setActiveTab(id);
              }}
              className={`p-1.5 rounded-full cursor-pointer transition-opacity ${
                activeTab === id ? 'opacity-100 bg-black/10' : 'opacity-75 hover:opacity-100'
              }`}
            >
              <IconComp className="h-3.5 w-3.5" strokeWidth={activeTab === id ? 2.6 : 2} />
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
};
