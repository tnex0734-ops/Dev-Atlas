import React, { useState } from 'react';
import {
  MessageSquare,
  Search,
  Star,
  ThumbsUp,
  Plus,
  Smartphone,
  Globe,
  Sparkles,
  Copy,
  ArrowRight,
  BarChart3,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  Target,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Zap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
} from 'recharts';
import { useProject } from '../../context/ProjectContext';
import { FeedbackIngestionPanel } from '../pm/FeedbackIngestionPanel';
import { DerivedFeedbackCluster } from '../../types/expansionTypes';
import { StatusBadge } from '../common/StatusBadge';
import { Modal } from '../common/Modal';
import { IconBadge3D } from '../common/IconBadge3D';
import { SentimentType, PlatformType, FeedbackItem } from '../../types';
import {
  BrandLogo,
  GooglePlayLogo,
  RedditLogo,
  AppStoreLogo,
  DiscordLogo,
  GitHubLogo,
  HackerNewsLogo,
  StackOverflowLogo,
  SupportDeskLogo,
  SurveyLogo,
  AllChannelsLogo,
  AndroidLogo,
  AppleLogo,
} from '../common/BrandLogos';

export const FeedbackHubView: React.FC = () => {
  const {
    feedback,
    upvoteFeedback,
    addFeedbackItem,
    setActiveSection,
    addPRD,
    showToast,
    liveMarketPayload,
    isSyncingLiveMarket,
    syncLiveProductMarket,
  } = useProject();

  const [selectedSource, setSelectedSource] = useState<string>('All');
  const [selectedSentiment, setSelectedSentiment] = useState<string>('All');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setAddModalOpen] = useState(false);
  const [selectedFeedbackForInspection, setSelectedFeedbackForInspection] = useState<FeedbackItem | null>(null);

  // Validated New Feedback Form State
  const [newComment, setNewComment] = useState('');
  const [newUserHandle, setNewUserHandle] = useState('');
  const [newSource, setNewSource] = useState<FeedbackItem['source']>('Google Play');
  const [newSentiment, setNewSentiment] = useState<SentimentType>('negative');
  const [newPlatform, setNewPlatform] = useState<PlatformType>('Android');
  const [newRating, setNewRating] = useState(4);
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const sources: Array<'All' | FeedbackItem['source']> = [
    'All',
    'App Store',
    'GitHub Issues',
    'Hacker News',
    'Stack Overflow',
    'Support Desk',
    'Google Play',
    'Reddit',
    'Discord',
    'User Survey',
  ];

  const appStoreItems = feedback.filter((f) => f.source === 'App Store');
  const androidOrPlayItems = feedback.filter((f) => f.source === 'Google Play' || f.platform === 'Android');
  const githubItems = feedback.filter((f) => f.source === 'GitHub Issues');
  const communityItems = feedback.filter((f) => f.source === 'Hacker News' || f.source === 'Stack Overflow' || f.source === 'Reddit');

  const avgAppStoreRating =
    appStoreItems.length > 0
      ? (appStoreItems.reduce((sum, f) => sum + (f.rating || 0), 0) / appStoreItems.length).toFixed(1)
      : '—';

  const positivePct =
    feedback.length > 0
      ? Math.round((feedback.filter((f) => f.sentiment === 'positive').length / feedback.length) * 100)
      : 0;

  const filteredFeedback = feedback.filter((item) => {
    const matchesSource = selectedSource === 'All' || item.source === selectedSource;
    const matchesSentiment = selectedSentiment === 'All' || item.sentiment === selectedSentiment;
    const matchesPlatform = selectedPlatform === 'All' || item.platform === selectedPlatform;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.comment.toLowerCase().includes(q) ||
      item.userHandle.toLowerCase().includes(q) ||
      item.source.toLowerCase().includes(q) ||
      Boolean(item.aiSummary && item.aiSummary.toLowerCase().includes(q)) ||
      Boolean(item.productArea && item.productArea.toLowerCase().includes(q));
    return matchesSource && matchesSentiment && matchesPlatform && matchesSearch;
  });

  // Bar Graph Data: Real dynamic volume & average impact by active channel
  const channelBarData = [
    { label: 'App Store', items: appStoreItems },
    { label: 'GitHub', items: githubItems },
    { label: 'Hacker News', items: feedback.filter((f) => f.source === 'Hacker News') },
    { label: 'Stack Overflow', items: feedback.filter((f) => f.source === 'Stack Overflow') },
    { label: 'Google Play', items: feedback.filter((f) => f.source === 'Google Play') },
    { label: 'Support', items: feedback.filter((f) => f.source === 'Support Desk') },
  ]
    .filter((row) => row.items.length > 0 || row.label === 'App Store' || row.label === 'GitHub')
    .map((row) => ({
      channel: row.label,
      count: row.items.length,
      impact:
        row.items.length > 0
          ? Math.round(row.items.reduce((acc, x) => acc + (x.impactScore || 65), 0) / row.items.length)
          : 0,
    }));

  // Donut Chart Data: Computed strictly from current feedback records
  const sentimentDistribution = [
    { name: 'Positive', value: feedback.filter((f) => f.sentiment === 'positive').length, color: '#10B981' },
    { name: 'Neutral', value: feedback.filter((f) => f.sentiment === 'neutral').length, color: '#F59E0B' },
    { name: 'Negative / Issues', value: feedback.filter((f) => f.sentiment === 'negative').length, color: '#FF6039' },
  ];

  const CustomChartTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="rounded-xl bg-[#18181b]/95 backdrop-blur-md border border-white/10 px-3.5 py-2.5 text-white shadow-xl text-xs space-y-1 font-sans">
          <p className="font-semibold text-[#FF6039]">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={`item-${index}`} className="flex items-center justify-between gap-4 text-[11px]">
              <span className="text-zinc-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill }} />
                {entry.name}:
              </span>
              <span className="font-semibold text-white">{entry.value}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  const handleAddFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedComment = newComment.trim();
    const trimmedHandle = newUserHandle.trim();
    const trimmedUrl = newSourceUrl.trim();

    if (trimmedHandle.length < 2) {
      setFormError('Enter a valid user handle (at least 2 characters).');
      return;
    }
    if (trimmedComment.length < 10) {
      setFormError('Feedback comment must be at least 10 characters.');
      return;
    }
    if (trimmedUrl) {
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== 'https:') {
          setFormError('Source URL must start with https://.');
          return;
        }
      } catch {
        setFormError('Enter a valid https:// source URL or leave it blank.');
        return;
      }
    }

    const clampedRating = Math.min(5, Math.max(1, Number(newRating) || 4));
    addFeedbackItem({
      source: newSource,
      userHandle: trimmedHandle.startsWith('@') ? trimmedHandle : `@${trimmedHandle}`,
      comment: trimmedComment,
      sentiment: newSentiment,
      platform: newPlatform,
      rating: clampedRating,
      appVersion: 'PostHog / Manual',
      aiSummary: `${newSource} (${newPlatform}): ${trimmedComment.slice(0, 72)}${trimmedComment.length > 72 ? '...' : ''}`,
      severity: newSentiment === 'negative' ? 'high' : 'low',
      impactScore: newSentiment === 'negative' ? 78 : 58,
      affectedUsersEstimate: 45,
      productArea: newPlatform === 'Android' ? 'Android Mobile App' : newPlatform === 'iOS' ? 'iOS Mobile App' : 'Web Platform',
      tags: [newPlatform, newSource],
      ...(trimmedUrl ? { sourceUrl: trimmedUrl } : {}),
    });

    setAddModalOpen(false);
    setNewComment('');
    setNewUserHandle('');
    setNewSourceUrl('');
    setFormError(null);
    showToast(`Logged feedback from ${newSource}.`, 'success');
  };

  const handlePromoteToPRD = (item: FeedbackItem) => {
    addPRD({
      reqCode: `PRD-${Math.floor(100 + Math.random() * 900)}`,
      title: item.aiSummary || `Address Feedback: ${item.userHandle}`,
      problemStatement: `User feedback from ${item.source} (${item.userHandle}): "${item.comment}". Root Cause: ${item.aiKeyTakeaway || 'Investigate reported behavior.'}`,
      businessImpact: `Severity: ${item.severity || 'Medium'}. Affects ~${item.affectedUsersEstimate || 50} users. Impact score: ${item.impactScore || 75}/100.`,
      userStories: [
        `As a user on ${item.platform}, I need ${item.aiSummary || 'the reported issue resolved'} so that I can reliably use the application.`,
      ],
      acceptanceCriteria: [
        `Resolve root cause: ${item.aiKeyTakeaway || item.aiSummary || item.comment}`,
        `Verify zero regressions on ${item.platform} under production conditions`,
        `Pass automated tests and release checks`,
      ],
      priority: item.severity === 'critical' ? 'P0' : item.severity === 'high' ? 'P1' : 'P2',
      targetRelease: 'v1.4.1',
      stage: 'Discovery',
      leadPM: 'Alex Thorne',
      leadDesigner: 'Maya Lin',
      leadDev: 'Dev Squad Alpha',
      originFeedbackCount: 1,
    });
    showToast(`Promoted feedback to PRD Requirement!`, 'success');
    setSelectedFeedbackForInspection(null);
    setActiveSection('requirements');
  };

  const getSourceBadge = (source: string) => {
    switch (source) {
      case 'Google Play':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-2xs">
            <GooglePlayLogo className="h-3.5 w-3.5 shrink-0" />
            <span>Google Play</span>
          </span>
        );
      case 'Reddit':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-orange-50 text-[#C2410C] border border-orange-200/80 shadow-2xs">
            <RedditLogo className="h-3.5 w-3.5 shrink-0" />
            <span>Reddit</span>
          </span>
        );
      case 'App Store':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-sky-50 text-sky-800 border border-sky-200/80 shadow-2xs">
            <AppStoreLogo className="h-3.5 w-3.5 shrink-0" />
            <span>App Store</span>
          </span>
        );
      case 'Discord':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-indigo-50 text-indigo-800 border border-indigo-200/80 shadow-2xs">
            <DiscordLogo className="h-3.5 w-3.5 shrink-0" />
            <span>Discord</span>
          </span>
        );
      case 'GitHub Issues':
      case 'GitHub':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-zinc-100 text-zinc-900 border border-zinc-200/80 shadow-2xs">
            <GitHubLogo className="h-3.5 w-3.5 shrink-0" />
            <span>GitHub</span>
          </span>
        );
      case 'Support Desk':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-teal-50 text-teal-800 border border-teal-200/80 shadow-2xs">
            <SupportDeskLogo className="h-3.5 w-3.5 shrink-0" />
            <span>Support</span>
          </span>
        );
      case 'Hacker News':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-orange-50 text-orange-900 border border-orange-200/80 shadow-2xs">
            <HackerNewsLogo className="h-3.5 w-3.5 shrink-0" />
            <span>Hacker News</span>
          </span>
        );
      case 'Stack Overflow':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-amber-50 text-amber-900 border border-amber-200/80 shadow-2xs">
            <StackOverflowLogo className="h-3.5 w-3.5 shrink-0" />
            <span>Stack Overflow</span>
          </span>
        );
      case 'User Survey':
      case 'Surveys':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-purple-50 text-purple-800 border border-purple-200/80 shadow-2xs">
            <SurveyLogo className="h-3.5 w-3.5 shrink-0" />
            <span>Surveys</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-sans font-medium bg-zinc-100 text-zinc-700 border border-zinc-200/80 shadow-2xs">
            <AllChannelsLogo className="h-3.5 w-3.5 shrink-0" />
            <span>{source}</span>
          </span>
        );
    }
  };

  const getItemRadarData = (item: FeedbackItem) => [
    { subject: 'Severity', value: item.severity === 'critical' ? 95 : item.severity === 'high' ? 80 : 50, fullMark: 100 },
    { subject: 'Blast Radius', value: Math.min(100, Math.round((item.affectedUsersEstimate || 50) / 4.2)), fullMark: 100 },
    { subject: 'Friction', value: item.impactScore || 70, fullMark: 100 },
    { subject: 'Blocker Risk', value: item.severity === 'critical' ? 100 : item.severity === 'high' ? 75 : 40, fullMark: 100 },
    { subject: 'Upvotes', value: Math.min(100, (item.upvotes || 10) * 1.4), fullMark: 100 },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#EBE5DC] pb-4">
        <div className="flex items-center gap-3">
          <IconBadge3D
            icon={<MessageSquare className="h-5 w-5 text-white" />}
            color="orange"
            size="md"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="type-page-title text-[#18181b]">
                PostHog Feedback &amp; Issues
              </h1>
              <span
                className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border ${liveMarketPayload?.liveFetched
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-[#FAF7F2] text-[#52525b] border-[#E4DDD2]'
                  }`}
              >
                {liveMarketPayload?.liveFetched ? 'Live Multi-Source Sync' : 'PostHog Multi-Source'}
              </span>
              {liveMarketPayload?.npmWeeklyDownloads && (
                <span className="font-mono text-[10px] text-[#52525b] tabular-nums">
                  {(liveMarketPayload.npmWeeklyDownloads / 1_000_000).toFixed(1)}M npm/wk
                </span>
              )}
              {liveMarketPayload?.posthogStatus && (
                <span className="font-mono text-[10px] text-[#52525b]">
                  {liveMarketPayload.posthogStatus.description}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSyncingLiveMarket}
            onClick={() => void syncLiveProductMarket(true)}
            className="btn-secondary-dark text-xs py-2 px-3 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingLiveMarket ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isSyncingLiveMarket ? 'Syncing...' : 'Sync Channels'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('user-issues')}
            className="btn-secondary-dark text-xs py-2 px-3"
          >
            <span>Clusters</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setAddModalOpen(true);
            }}
            className="btn-primary-orange text-xs py-2 px-3.5"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log Feedback</span>
          </button>
        </div>
      </div>

      {/* Multi-Source Channel Summary Cards (Minimal text, clickable channel filters) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setSelectedSource(selectedSource === 'App Store' ? 'All' : 'App Store')}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${selectedSource === 'App Store' ? 'border-[#FF6039] bg-[#FFF9F6]' : 'border-[#EBE5DC] bg-white hover:border-[#FF6039]/50'
            }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181b]">
              <AppStoreLogo className="h-4 w-4 shrink-0" />
              App Store
            </span>
            <span className="font-mono text-[11px] font-semibold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200 tabular-nums">
              {appStoreItems.length}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-bold text-[#18181b]">{avgAppStoreRating}</span>
            <span className="text-amber-500 text-xs" aria-hidden="true">★</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedPlatform(selectedPlatform === 'Android' ? 'All' : 'Android')}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${selectedPlatform === 'Android' ? 'border-[#FF6039] bg-[#FFF9F6]' : 'border-[#EBE5DC] bg-white hover:border-[#FF6039]/50'
            }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181b]">
              <GooglePlayLogo className="h-4 w-4 shrink-0" />
              Play / Android
            </span>
            <span className="font-mono text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 tabular-nums">
              {androidOrPlayItems.length}
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold text-[#18181b] tabular-nums">
            {androidOrPlayItems.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedSource(selectedSource === 'GitHub Issues' ? 'All' : 'GitHub Issues')}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${selectedSource === 'GitHub Issues' ? 'border-[#FF6039] bg-[#FFF9F6]' : 'border-[#EBE5DC] bg-white hover:border-[#FF6039]/50'
            }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181b]">
              <GitHubLogo className="h-4 w-4 shrink-0" />
              GitHub SDKs
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#18181b] bg-zinc-100 px-2 py-0.5 rounded-full border border-zinc-200 tabular-nums">
              {githubItems.length}
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold text-[#18181b] tabular-nums">
            {githubItems.reduce((s, r) => s + (r.upvotes || 0), 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedSource('All');
            setSelectedPlatform('All');
            setSelectedSentiment('All');
          }}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${selectedSource === 'All' && selectedPlatform === 'All'
            ? 'border-[#FF6039] bg-[#FFF9F6]'
            : 'border-[#EBE5DC] bg-white hover:border-[#FF6039]/50'
            }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181b]">
              <HackerNewsLogo className="h-4 w-4 shrink-0" />
              All Channels ({communityItems.length} Q&amp;A)
            </span>
            <span className="font-mono text-[11px] font-semibold text-white bg-[#18181b] px-2 py-0.5 rounded-full tabular-nums">
              {feedback.length}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-bold text-[#18181b]">{positivePct}%</span>
            <span className="text-xs font-medium text-emerald-700">Positive</span>
          </div>
        </button>
      </div>

      {/* Visible Dual Analytics Charts (Bar Chart + Sentiment Donut) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-7 rounded-2xl border border-[#EBE5DC] bg-white p-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#f4f4f5]">
            <h2 className="type-card-title text-sm font-semibold text-[#18181b]">
              Channel Volume &amp; Impact
            </h2>
          </div>
          <div className="mt-3 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelBarData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f4f4f5" />
                <XAxis dataKey="channel" tick={{ fontSize: 11, fill: '#52525b' }} stroke="#EBE5DC" />
                <YAxis tick={{ fontSize: 11, fill: '#52525b' }} stroke="#EBE5DC" />
                <Tooltip content={<CustomChartTooltip />} />
                <Bar dataKey="count" name="Signals" fill="#FF6039" radius={[6, 6, 0, 0]} />
                <Bar dataKey="impact" name="Avg Impact" fill="#18181B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="col-span-12 lg:col-span-5 rounded-2xl border border-[#EBE5DC] bg-white p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 border-b border-[#f4f4f5]">
            <h2 className="type-card-title text-sm font-semibold text-[#18181b]">
              Sentiment ({feedback.length})
            </h2>
          </div>
          <div className="my-1 h-36 w-full flex items-center justify-center relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sentimentDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={62}
                  paddingAngle={4}
                >
                  {sentimentDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<CustomChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-lg font-bold text-[#18181b] tabular-nums">{positivePct}%</span>
              <span className="text-[10px] font-medium text-emerald-700">Positive</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px] pt-2 border-t border-[#f4f4f5]">
            {sentimentDistribution.map((item) => (
              <div key={item.name} className="flex items-center justify-between px-2 py-1 rounded bg-[#FAF7F2]">
                <span className="flex items-center gap-1.5 truncate text-[#18181b]">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  {item.name.split(' ')[0]}
                </span>
                <span className="font-bold text-[#18181b] tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Search & Native Dropdown Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-[#EBE5DC] bg-white p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#52525b]" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search PostHog feedback"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reviews, issues, handles, or areas..."
            className="w-full rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] pl-9 pr-3 py-1.5 text-xs text-[#18181b] placeholder-[#71717a] focus:bg-white focus:border-[#FF6039] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter by source"
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            {sources.map((s) => (
              <option key={s} value={s}>
                Source: {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by sentiment"
            value={selectedSentiment}
            onChange={(e) => setSelectedSentiment(e.target.value)}
            className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            <option value="All">Sentiment: All</option>
            <option value="positive">Positive</option>
            <option value="neutral">Neutral</option>
            <option value="negative">Negative</option>
          </select>

          <select
            aria-label="Filter by platform"
            value={selectedPlatform}
            onChange={(e) => setSelectedPlatform(e.target.value)}
            className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-medium text-[#18181b] focus:border-[#FF6039] focus:outline-none"
          >
            <option value="All">Platform: All</option>
            <option value="iOS">iOS</option>
            <option value="Android">Android</option>
            <option value="Web">Web</option>
            <option value="Backend / Cloud">Backend / Cloud</option>
            <option value="Cross-Platform">Cross-Platform</option>
          </select>
        </div>
      </div>

      {/* Showing count indicator */}
      <div className="flex items-center justify-between text-xs font-sans text-[#52525b]">
        <span>
          Showing <strong className="text-[#18181b] font-semibold">{filteredFeedback.length}</strong> of {feedback.length} items
        </span>
        {(selectedSource !== 'All' || selectedSentiment !== 'All' || selectedPlatform !== 'All' || searchQuery) && (
          <button
            type="button"
            onClick={() => {
              setSelectedSource('All');
              setSelectedSentiment('All');
              setSelectedPlatform('All');
              setSearchQuery('');
            }}
            className="text-[#C2410C] hover:underline font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Feedback Stream Grid - Impeccable AI-Summarized Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredFeedback.map((fb) => {
          const sentimentVariants: Record<SentimentType, 'green' | 'neutral' | 'red'> = {
            positive: 'green',
            neutral: 'neutral',
            negative: 'red',
          };

          return (
            <div
              key={fb.id}
              onClick={() => setSelectedFeedbackForInspection(fb)}
              className="group rounded-2xl border border-[#EBE5DC] bg-white p-5 flex flex-col justify-between hover:border-[#FF6039]/60 hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer relative"
            >
              <div>
                {/* Card Header: User Avatar & Handle + Source Badge + Rating & Sentiment */}
                <div className="flex items-center justify-between border-b border-[#f4f4f5] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-7 w-7 rounded-full bg-[#18181b] flex items-center justify-center text-white text-xs font-bold font-sans shadow-2xs">
                      {fb.userHandle.replace(/^[@/]/, '').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <span className="font-sans text-xs font-semibold text-[#18181b] block">
                        {fb.userHandle}
                      </span>
                    </div>
                    {getSourceBadge(fb.source)}
                  </div>

                  <div className="flex items-center gap-2">
                    {fb.rating && (
                      <div className="flex items-center text-amber-500 text-xs font-semibold font-sans">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        <span className="ml-1">{fb.rating}/5</span>
                      </div>
                    )}
                    <StatusBadge label={fb.sentiment} variant={sentimentVariants[fb.sentiment]} size="sm" dot={true} />
                  </div>
                </div>

                {/* Primary AI Problem Summary Block */}
                <div className="mt-3.5 rounded-xl bg-[#FFF9F6] border border-[#FFD6CC] p-3.5 group-hover:border-[#FF6039]/60 transition-all shadow-2xs">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 text-xs font-sans font-bold text-[#E54D26]">
                      <Sparkles className="h-3.5 w-3.5 text-[#FF6039]" />
                      <span>AI Problem Summary</span>
                    </div>

                    {fb.severity && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-sans font-semibold uppercase tracking-wider flex items-center gap-1 ${fb.severity === 'critical'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                          : fb.severity === 'high'
                            ? 'bg-orange-50 text-[#C2410C] border border-orange-200/80'
                            : fb.severity === 'medium'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                          }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${fb.severity === 'critical'
                            ? 'bg-rose-500'
                            : fb.severity === 'high'
                              ? 'bg-orange-500'
                              : fb.severity === 'medium'
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                        />
                        {fb.severity === 'critical' ? 'P0 Blocker' : `${fb.severity} priority`}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm font-semibold font-sans text-[#18181b] leading-relaxed">
                    {fb.aiSummary || fb.comment}
                  </p>

                  <div className="mt-2.5 pt-2 border-t border-[#f4f4f5] flex items-center justify-between gap-3 text-xs">
                    <span className="font-sans text-[11px] text-[#52525b] tabular-nums">
                      Impact <strong className="text-[#E54D26]">{fb.impactScore || 75}/100</strong> • ~{fb.affectedUsersEstimate || 50} users
                    </span>
                    {fb.sourceUrl && (
                      <a
                        href={fb.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#C2410C] hover:underline"
                      >
                        <span>{fb.externalRef || 'Source'}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Verbatim Teaser */}
                <p className="mt-2.5 px-1 text-xs text-[#52525b] line-clamp-2 leading-relaxed">
                  {fb.comment}
                </p>

                {fb.productArea && (
                  <div className="mt-2.5 px-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FAF7F2] text-[11px] font-sans text-[#52525b] border border-[#EBE5DC]">
                      <Layers className="h-3 w-3 text-[#52525b]" aria-hidden="true" />
                      {fb.productArea}
                    </span>
                  </div>
                )}
              </div>

              {/* Card Footer */}
              <div className="mt-4 pt-3 border-t border-[#f4f4f5] flex items-center justify-between text-xs font-sans">
                <div className="flex items-center gap-2.5 text-[#52525b]">
                  <div className="flex items-center gap-1 font-semibold text-[#18181b]">
                    {fb.platform === 'Android' && <AndroidLogo className="h-3.5 w-3.5 shrink-0" />}
                    {fb.platform === 'iOS' && <AppleLogo className="h-3.5 w-3.5 shrink-0 text-[#18181b]" />}
                    {fb.platform === 'Web' && <Globe className="h-3.5 w-3.5 shrink-0 text-[#2563eb]" />}
                    {fb.platform === 'Cross-Platform' && <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#7c3aed]" />}
                    <span>{fb.platform}</span>
                  </div>
                  <span>•</span>
                  <span>{fb.date}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-sans font-semibold text-[#C2410C] group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                    <span>Inspect</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      upvoteFeedback(fb.id);
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-[#EBE5DC] bg-white px-2.5 py-1 text-[#52525b] hover:text-[#18181b] hover:border-[#FF6039] transition-all cursor-pointer"
                    title="Upvote / Prioritize signal"
                  >
                    <ThumbsUp className="h-3.5 w-3.5 text-[#FF6039]" />
                    <span className="font-bold text-[#18181b] text-xs font-sans">{fb.upvotes || 0}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* CSV Import Preview, Provenance & Derived Clusters */}
      <FeedbackIngestionPanel
        onPromoteClusterToPRD={(cluster: DerivedFeedbackCluster) => {
          addPRD({
            reqCode: `PRD-CLU-${Date.now().toString().slice(-3)}`,
            title: `Resolve ${cluster.topic} (${cluster.count} feedback records)`,
            problemStatement: `Derived from ${cluster.count} feedback record(s) between ${cluster.firstSeen} and ${cluster.lastSeen}. Example: "${cluster.records[0]?.text || ''}"`,
            businessImpact: `Covers ${cluster.count} unique user reports.${cluster.avgRating !== null ? ` Mean rating: ${cluster.avgRating}/5.` : ''
              }`,
            userStories: [
              `As a PostHog user, I want ${cluster.topic.toLowerCase()} friction fixed cleanly across flows.`,
            ],
            acceptanceCriteria: [
              `Address reported issues across ${cluster.records.map((r) => r.id).slice(0, 4).join(', ')}`,
            ],
            priority: cluster.count >= 4 ? 'P0' : 'P1',
            targetRelease: 'Q1 2027',
            stage: 'Discovery',
            leadPM: 'tnex0734-ops',
            leadDesigner: 'Design Systems',
            leadDev: 'DevAtlas Core',
            originFeedbackCount: cluster.count,
          });
          showToast(`Promoted cluster "${cluster.topic}" to PRDs & Requirements`, 'success');
          setActiveSection('requirements');
        }}
        onToast={showToast}
      />

      {/* Deep-Dive Inspection Modal */}
      {selectedFeedbackForInspection && (
        <Modal
          isOpen={!!selectedFeedbackForInspection}
          onClose={() => setSelectedFeedbackForInspection(null)}
          title="Review Details & Impact"
          subtitle={`Multi-channel signal from ${selectedFeedbackForInspection.userHandle} via ${selectedFeedbackForInspection.source}`}
          maxWidth="4xl"
        >
          <div className="space-y-6">
            {/* Top Source Meta Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF7F2] border border-[#EBE5DC] rounded-xl p-3.5 text-xs font-sans">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <BrandLogo source={selectedFeedbackForInspection.source} className="h-5 w-5" />
                  <span className="font-bold text-[#18181b] text-sm">
                    {selectedFeedbackForInspection.source}
                  </span>
                </div>
                <span className="text-[#d4d4d8]">•</span>
                <span className="font-semibold text-[#18181b]">{selectedFeedbackForInspection.userHandle}</span>
                <span className="text-[#d4d4d8]">•</span>
                <div className="flex items-center gap-1 text-[#52525b]">
                  {selectedFeedbackForInspection.platform === 'Android' && <AndroidLogo className="h-3.5 w-3.5" />}
                  {selectedFeedbackForInspection.platform === 'iOS' && <AppleLogo className="h-3.5 w-3.5 text-[#18181b]" />}
                  {selectedFeedbackForInspection.platform === 'Web' && <Globe className="h-3.5 w-3.5 text-[#2563eb]" />}
                  {selectedFeedbackForInspection.platform === 'Cross-Platform' && <Smartphone className="h-3.5 w-3.5 text-[#7c3aed]" />}
                  <span>{selectedFeedbackForInspection.platform}</span>
                </div>
                <span className="text-[#d4d4d8]">•</span>
                <span className="text-[#52525b] font-medium">{selectedFeedbackForInspection.appVersion}</span>
              </div>

              <div className="flex items-center gap-2.5">
                {selectedFeedbackForInspection.rating && (
                  <div className="flex items-center text-amber-500 font-bold">
                    <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                    <span className="ml-1 text-sm">{selectedFeedbackForInspection.rating}/5</span>
                  </div>
                )}
                <StatusBadge
                  label={selectedFeedbackForInspection.sentiment}
                  variant={
                    selectedFeedbackForInspection.sentiment === 'positive'
                      ? 'green'
                      : selectedFeedbackForInspection.sentiment === 'neutral'
                        ? 'neutral'
                        : 'red'
                  }
                  size="sm"
                  dot={true}
                />
              </div>
            </div>

            {/* Side-by-Side: AI Summary vs. Actual Raw Review */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left Column: AI Summary */}
              <div className="rounded-xl border border-[#FFD6CC] bg-[#FFF9F6] p-4.5 space-y-3.5 shadow-2xs">
                <div className="flex items-center justify-between pb-2 border-b border-[#FFD6CC]">
                  <div className="flex items-center gap-2 text-xs font-sans font-bold text-[#E54D26]">
                    <Sparkles className="h-4 w-4 text-[#FF6039]" />
                    <span>AI Problem Summary & Recommendation</span>
                  </div>
                  <span className="text-[10px] font-sans px-2.5 py-0.5 rounded-full bg-[#FF6039] text-white font-bold">
                    AI Analyzed
                  </span>
                </div>

                <div>
                  <span className="block text-[11px] font-sans font-semibold uppercase tracking-wider text-[#52525b] mb-1">
                    Problem Summary
                  </span>
                  <p className="text-sm font-bold font-sans text-[#18181b] leading-relaxed">
                    {selectedFeedbackForInspection.aiSummary || selectedFeedbackForInspection.comment}
                  </p>
                </div>

                {selectedFeedbackForInspection.aiKeyTakeaway && (
                  <div className="bg-white rounded-lg border border-[#FFD6CC] p-3">
                    <span className="block text-[11px] font-sans font-semibold uppercase tracking-wider text-[#E54D26] mb-1">
                      What happened
                    </span>
                    <p className="text-xs font-sans text-[#18181b] leading-relaxed">
                      {selectedFeedbackForInspection.aiKeyTakeaway}
                    </p>
                  </div>
                )}

                {selectedFeedbackForInspection.aiRecommendedAction && (
                  <div className="bg-white rounded-xl border border-[#FFD6CC] p-3.5 shadow-2xs font-sans">
                    <span className="block text-[11px] font-sans font-bold uppercase tracking-wider text-[#C2410C] mb-1.5 flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 text-[#FF6039]" />
                      Suggested Action
                    </span>
                    <p className="text-xs text-[#18181b] font-medium leading-relaxed">
                      {selectedFeedbackForInspection.aiRecommendedAction}
                    </p>
                  </div>
                )}
              </div>

              {/* Right Column: Actual User Review */}
              <div className="rounded-xl border border-[#EBE5DC] bg-white p-4.5 space-y-3.5 shadow-2xs flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f4f4f5]">
                    <div className="flex items-center gap-2 text-xs font-sans font-bold text-[#18181b]">
                      <MessageSquare className="h-4 w-4 text-[#52525b]" />
                      <span>Actual User Review</span>
                    </div>
                    <span className="text-[10px] font-sans px-2.5 py-0.5 rounded-full bg-[#FAF7F2] text-[#52525b] font-semibold border border-[#EBE5DC]">
                      Original
                    </span>
                  </div>

                  <div className="relative rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3.5 text-xs sm:text-sm text-[#18181b] leading-relaxed font-sans">
                    <p className="text-[#18181b] leading-relaxed">
                      "{selectedFeedbackForInspection.comment}"
                    </p>
                  </div>

                  <div className="space-y-2 pt-1 text-xs font-sans text-[#52525b]">
                    <div className="flex items-center justify-between py-1 border-b border-[#f4f4f5]">
                      <span>Source Platform</span>
                      <span className="font-semibold text-[#18181b]">{selectedFeedbackForInspection.source}</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-[#f4f4f5]">
                      <span>Author</span>
                      <span className="font-semibold text-[#18181b]">{selectedFeedbackForInspection.userHandle}</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-[#f4f4f5]">
                      <span>Date</span>
                      <span className="text-[#18181b] font-medium">{selectedFeedbackForInspection.date}</span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span>Build</span>
                      <span className="font-sans text-[#18181b] font-medium">{selectedFeedbackForInspection.appVersion}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#f4f4f5] flex items-center justify-between">
                  <span className="text-xs text-[#52525b] font-sans">Community Upvotes</span>
                  <button
                    onClick={() => upvoteFeedback(selectedFeedbackForInspection.id)}
                    className="flex items-center gap-1.5 rounded-lg border border-[#EBE5DC] bg-white px-3 py-1.5 text-xs font-sans text-[#52525b] hover:text-[#18181b] hover:border-[#FF6039] transition-all cursor-pointer shadow-2xs"
                  >
                    <ThumbsUp className="h-3.5 w-3.5 text-[#FF6039]" />
                    <span className="font-bold text-[#18181b]">{selectedFeedbackForInspection.upvotes || 0} Upvotes</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Impact Telemetry Row */}
            <div className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EBE5DC] pb-2">
                <div className="flex items-center gap-2 text-xs font-sans font-bold text-[#18181b]">
                  <BarChart3 className="h-4 w-4 text-[#FF6039]" />
                  <span>Impact Metrics & Key Telemetry</span>
                </div>
                <span className="text-[11px] font-sans text-[#52525b]">Signal Profile</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl p-3 border border-[#EBE5DC] shadow-2xs">
                  <span className="text-[10px] font-sans text-[#52525b] uppercase font-semibold block">Impact Score</span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-bold font-sans text-[#18181b]">
                      {selectedFeedbackForInspection.impactScore || 75}
                    </span>
                    <span className="text-xs font-sans text-[#52525b]">/100</span>
                  </div>
                </div>

                <div className="bg-white rounded-xl p-3 border border-[#EBE5DC] shadow-2xs">
                  <span className="text-[10px] font-sans text-[#52525b] uppercase font-semibold block">Affected Users</span>
                  <div className="mt-1 text-xl font-bold font-sans text-[#18181b]">
                    ~{selectedFeedbackForInspection.affectedUsersEstimate || 150}
                  </div>
                </div>

                <div className="bg-white rounded-xl p-3 border border-[#EBE5DC] shadow-2xs">
                  <span className="text-[10px] font-sans text-[#52525b] uppercase font-semibold block">Severity</span>
                  <div className="mt-1 text-base font-bold font-sans capitalize text-[#E54D26]">
                    {selectedFeedbackForInspection.severity || 'Medium'}
                  </div>
                </div>

                <div className="bg-white rounded-xl p-3 border border-[#EBE5DC] shadow-2xs">
                  <span className="text-[10px] font-sans text-[#52525b] uppercase font-semibold block">Product Area</span>
                  <div className="mt-1 text-xs font-bold font-sans text-[#18181b] truncate">
                    {selectedFeedbackForInspection.productArea || 'Core Platform'}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer - Sticky at bottom */}
            <div className="sticky bottom-0 bg-white pt-3 pb-1 border-t border-[#EBE5DC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(
                    `[${selectedFeedbackForInspection.source}] ${selectedFeedbackForInspection.aiSummary || selectedFeedbackForInspection.comment} (Reported by ${selectedFeedbackForInspection.userHandle})`
                  );
                  showToast('Copied summary to clipboard!', 'info');
                }}
                className="btn-secondary-dark flex items-center justify-center gap-1.5"
              >
                <Copy className="h-4 w-4" />
                <span>Copy Summary</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedFeedbackForInspection(null)}
                  className="btn-secondary-dark"
                >
                  Close
                </button>
                <button
                  onClick={() => handlePromoteToPRD(selectedFeedbackForInspection)}
                  className="btn-primary-orange flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Promote to PRD</span>
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Ingest Feedback Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {
          setFormError(null);
          setAddModalOpen(false);
        }}
        title="Log Feedback Signal"
      >
        <form onSubmit={handleAddFeedback} noValidate className="space-y-4 font-sans">
          {formError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="fb-source" className="block text-xs font-semibold text-[#52525b] uppercase mb-1">
                Source
              </label>
              <select
                id="fb-source"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value as FeedbackItem['source'])}
                className="w-full rounded-lg border border-[#EBE5DC] bg-white p-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              >
                {sources.filter((s) => s !== 'All').map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fb-platform" className="block text-xs font-semibold text-[#52525b] uppercase mb-1">
                Platform
              </label>
              <select
                id="fb-platform"
                value={newPlatform}
                onChange={(e) => setNewPlatform(e.target.value as PlatformType)}
                className="w-full rounded-lg border border-[#EBE5DC] bg-white p-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              >
                <option value="Android">Android</option>
                <option value="iOS">iOS</option>
                <option value="Web">Web</option>
                <option value="Backend / Cloud">Backend / Cloud</option>
                <option value="Cross-Platform">Cross-Platform</option>
              </select>
            </div>
            <div>
              <label htmlFor="fb-sentiment" className="block text-xs font-semibold text-[#52525b] uppercase mb-1">
                Sentiment
              </label>
              <select
                id="fb-sentiment"
                value={newSentiment}
                onChange={(e) => setNewSentiment(e.target.value as SentimentType)}
                className="w-full rounded-lg border border-[#EBE5DC] bg-white p-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              >
                <option value="negative">Negative</option>
                <option value="neutral">Neutral</option>
                <option value="positive">Positive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fb-handle" className="block text-xs font-semibold text-[#52525b] uppercase mb-1">
                User Handle *
              </label>
              <input
                id="fb-handle"
                type="text"
                value={newUserHandle}
                onChange={(e) => setNewUserHandle(e.target.value)}
                placeholder="@reviewer_handle"
                className="w-full rounded-lg border border-[#EBE5DC] bg-white p-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="fb-rating" className="block text-xs font-semibold text-[#52525b] uppercase mb-1">
                Rating (1-5)
              </label>
              <select
                id="fb-rating"
                value={newRating}
                onChange={(e) => setNewRating(Number(e.target.value))}
                className="w-full rounded-lg border border-[#EBE5DC] bg-white p-2 text-xs text-[#18181b] focus:border-[#FF6039] focus:outline-none"
              >
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>{r} / 5</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fb-source-url" className="block text-xs font-semibold text-[#52525b] uppercase mb-1">
              Source URL (optional, https://)
            </label>
            <input
              id="fb-source-url"
              type="url"
              value={newSourceUrl}
              onChange={(e) => setNewSourceUrl(e.target.value)}
              placeholder="https://play.google.com/store/..."
              className="w-full rounded-lg border border-[#EBE5DC] bg-white p-2 text-xs font-mono text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fb-comment" className="block text-xs font-semibold text-[#52525b] uppercase mb-1">
              Feedback Comment *
            </label>
            <textarea
              id="fb-comment"
              rows={3}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Paste review or feedback text (min 10 chars)..."
              className="w-full rounded-lg border border-[#EBE5DC] bg-white p-2 text-xs sm:text-sm text-[#18181b] focus:border-[#FF6039] focus:outline-none"
            />
          </div>

          <div className="pt-3 border-t border-[#EBE5DC] flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setAddModalOpen(false);
              }}
              className="btn-secondary-dark text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary-orange text-xs">
              Save Feedback
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
