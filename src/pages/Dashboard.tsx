import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Funnel,
  FlaskConical,
  Database,
  Bell,
  Search,
  ChevronDown,
  TrendingUp,
  Users,
  DollarSign,
  Activity,
  Sparkles,
  X,
  Send,
  Bot,
  Calendar,
  Download,
  Filter,
  MoreHorizontal,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  CircleDot,
  Zap,
  Shield,
  KeyRound,
  Copy,
  Trash2,
  CreditCard,
  ExternalLink,
  Settings,
  Mail,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart as RePieChart,
  Pie,
} from 'recharts';
import { useStore } from '../store/useStore';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../hooks/useWorkspace';
import { useDashboardMetrics, type DashboardMetrics } from '../hooks/useDashboardMetrics';
import { useProjectApiKeys } from '../hooks/useProjectApiKeys';
import { isDemoMode } from '../lib/supabase';
import { supabase } from '../lib/supabase';
import { parseEventCsv } from '../lib/csv';
import { useAIInsights } from '../hooks/useAIInsights';
import { useBilling } from '../hooks/useBilling';
import { useEmailPreferences } from '../hooks/useEmailPreferences';
import { captureException, captureProductEvent } from '../lib/telemetry';

/* ─── Mock Data ─── */
const ltvData = [
  { month: 'Jan', actual: 420, predicted: 400 },
  { month: 'Feb', actual: 380, predicted: 410 },
  { month: 'Mar', actual: 510, predicted: 480 },
  { month: 'Apr', actual: 490, predicted: 520 },
  { month: 'May', actual: 610, predicted: 580 },
  { month: 'Jun', actual: 590, predicted: 620 },
  { month: 'Jul', actual: 720, predicted: 690 },
];

const funnelData = [
  { stage: 'Visitors', count: 45200, color: '#00F0FF' },
  { stage: 'Signups', count: 28500, color: '#00F0FF' },
  { stage: 'Activated', count: 18200, color: '#BFFF00' },
  { stage: 'Paid', count: 12400, color: '#BFFF00' },
  { stage: 'Retained', count: 8900, color: '#BFFF00' },
];

const channelData = [
  { name: 'Organic', value: 35, color: '#BFFF00' },
  { name: 'Paid', value: 25, color: '#00F0FF' },
  { name: 'Social', value: 20, color: '#FF0055' },
  { name: 'Email', value: 15, color: '#7C3AED' },
  { name: 'Direct', value: 5, color: '#A1A1AA' },
];

const recentActivity = [
  { id: 1, type: 'experiment', message: 'Experiment #42 reached significance', detail: 'Variant B: +23% conversion', time: '2 min ago', icon: FlaskConical, color: '#BFFF00' },
  { id: 2, type: 'alert', message: 'Anomaly detected in checkout funnel', detail: 'Drop: -12% from baseline', time: '15 min ago', icon: Shield, color: '#FF0055' },
  { id: 3, type: 'insight', message: 'AI Insight: LTV forecast updated', detail: 'Q3 projection: +12.5%', time: '1 hr ago', icon: Sparkles, color: '#00F0FF' },
  { id: 4, type: 'user', message: 'Enterprise team invite accepted', detail: 'TechCorp Inc. joined', time: '3 hr ago', icon: Users, color: '#BFFF00' },
  { id: 5, type: 'experiment', message: 'New experiment auto-deployed', detail: 'Pricing page headline test', time: '5 hr ago', icon: Zap, color: '#00F0FF' },
];

interface ChatMessage {
  id: number | string;
  role: 'assistant' | 'user';
  content: string;
  highlights?: Array<{ label: string; value: string; sentiment: 'positive' | 'neutral' | 'negative' }>;
  actions?: Array<{ label: string; action: 'open_funnels' | 'open_experiments' | 'open_sources' | 'none' }>;
}

const chatMessages: ChatMessage[] = [
  { id: 1, role: 'assistant', content: 'Hello! I am Nebula AI. Ask me anything about your data—predictions, anomalies, or optimization suggestions.' },
];

/* ─── Sidebar ─── */
function Sidebar() {
  const { sidebarCollapsed, toggleSidebar, currentPage, setCurrentPage, selectedProjectId, setSelectedProjectId } = useStore();
  const [projectsOpen, setProjectsOpen] = useState(true);
  const { user: authUser } = useAuth();
  const { workspace, projects, loading: workspaceLoading } = useWorkspace();
  const displayName = authUser?.user_metadata?.full_name || authUser?.email?.split('@')[0] || 'Demo User';
  const avatarUrl = authUser?.user_metadata?.avatar_url || '/images/avatar-1.jpg';

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'funnels', label: 'Funnels', icon: Funnel },
    { id: 'experiments', label: 'A/B Tests', icon: FlaskConical },
    { id: 'datalab', label: 'SQL Lab', icon: Database, requiresGrowth: true },
    { id: 'sources', label: 'API & Sources', icon: KeyRound },
    { id: 'billing', label: 'Billing', icon: CreditCard },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside
      className={`fixed left-0 top-0 h-full bg-surface border-r border-border-subtle z-40 transition-all duration-300 ${
        sidebarCollapsed ? 'w-16' : 'w-64'
      }`}
    >
      <div className="flex flex-col h-full">
        {/* Logo */}
        <div className="flex items-center justify-between px-4 h-16 border-b border-border-subtle">
          {!sidebarCollapsed && (
            <Link to="/" className="font-display font-bold text-lg text-text-primary">
              NEBULA
            </Link>
          )}
          <button
            onClick={toggleSidebar}
            className="w-8 h-8 rounded-lg hover:bg-surface-highlight flex items-center justify-center text-text-secondary transition-colors"
          >
            <BarChart3 size={16} className={`transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const locked = item.requiresGrowth &&
              workspace?.plan !== 'growth' &&
              workspace?.plan !== 'enterprise';
            return (
            <button
              key={item.id}
              disabled={locked}
              title={locked ? 'Upgrade to Growth to use SQL Lab' : undefined}
              onClick={() => setCurrentPage(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200 ${
                currentPage === item.id
                  ? 'bg-neon/10 text-neon'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-highlight'
              } ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <item.icon size={18} />
              {!sidebarCollapsed && <span>{item.label}</span>}
            </button>
          )})}

          <div className="pt-4 mt-4 border-t border-border-subtle">
            {!sidebarCollapsed && (
              <button
                onClick={() => setProjectsOpen(!projectsOpen)}
                className="flex items-center justify-between w-full px-3 py-2 text-xs uppercase tracking-wider text-text-secondary"
              >
                Projects
                <ChevronDown size={14} className={`transition-transform ${projectsOpen ? '' : '-rotate-90'}`} />
              </button>
            )}
            {projectsOpen && !sidebarCollapsed && (
              <div className="mt-1 space-y-1">
                {projects.map((project) => (
                  <button
                    key={project.id}
                    onClick={() => setSelectedProjectId(project.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm hover:text-text-primary hover:bg-surface-highlight transition-colors text-left ${
                      selectedProjectId === project.id ? 'text-neon bg-neon/5' : 'text-text-secondary'
                    }`}
                  >
                    <CircleDot size={14} />
                    {project.name}
                  </button>
                ))}
                {workspaceLoading && <p className="px-3 py-2 text-xs text-text-secondary">Loading projects…</p>}
              </div>
            )}
          </div>
        </nav>

        {/* Project Health */}
        {!sidebarCollapsed && (
          <div className="px-3 pb-4">
            <div className="glass rounded-xl p-4 border border-border-subtle">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-text-secondary uppercase tracking-wider">Project Health</span>
                <span className="text-xs text-neon font-mono">98.2%</span>
              </div>
              <div className="h-8">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ltvData.slice(-5)}>
                    <Area type="monotone" dataKey="actual" stroke="#BFFF00" fill="#BFFF00" fillOpacity={0.15} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* User */}
        <div className="px-3 pb-4 border-t border-border-subtle pt-4">
          <div className="flex items-center gap-3 px-3">
            <img src={avatarUrl} alt={displayName} className="w-8 h-8 rounded-full object-cover" />
            {!sidebarCollapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-sm text-text-primary truncate">{displayName}</p>
                <p className="text-xs text-text-secondary truncate capitalize">{workspace?.plan || 'Free'} · {workspace?.role || 'viewer'}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

/* ─── Top Bar ─── */
function TopBar() {
  const { notifications, markNotificationAsRead, toggleChat, sidebarCollapsed, selectedProjectId } = useStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const { signOut, user } = useAuth();
  const { workspace, projects } = useWorkspace();
  const activeProject = projects.find((project) => project.id === selectedProjectId) || projects[0];

  const handleSignOut = async () => {
    await signOut();
    window.location.assign('/login');
  };

  return (
    <header
      className={`fixed top-0 right-0 h-16 bg-surface/80 backdrop-blur-xl border-b border-border-subtle z-30 flex items-center justify-between px-6 transition-all duration-300 ${
        sidebarCollapsed ? 'left-16' : 'left-64'
      }`}
    >
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <span className="text-text-secondary">{workspace?.name || 'Workspace'}</span>
        <span className="text-text-secondary/50">/</span>
        <span className="text-text-primary font-medium">{activeProject?.name || 'Project'}</span>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSearchOpen(!searchOpen)}
          className="w-9 h-9 rounded-lg hover:bg-surface-highlight flex items-center justify-center text-text-secondary transition-colors"
        >
          <Search size={18} />
        </button>

        <div className="relative">
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="relative w-9 h-9 rounded-lg hover:bg-surface-highlight flex items-center justify-center text-text-secondary transition-colors"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-magenta rounded-full text-[10px] text-white flex items-center justify-center font-bold">
                {unreadCount}
              </span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                className="absolute right-0 top-12 w-80 glass-strong rounded-xl border border-border-subtle shadow-2xl overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between">
                  <span className="text-sm font-medium text-text-primary">Notifications</span>
                  <button
                    onClick={() => setNotifOpen(false)}
                    className="text-text-secondary hover:text-text-primary"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        markNotificationAsRead(n.id);
                        setNotifOpen(false);
                      }}
                      className={`w-full px-4 py-3 text-left hover:bg-surface-highlight transition-colors border-b border-border-subtle/50 ${
                        !n.read ? 'bg-neon/5' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                            n.type === 'success'
                              ? 'bg-neon'
                              : n.type === 'warning'
                              ? 'bg-magenta'
                              : 'bg-cyan'
                          }`}
                        />
                        <div>
                          <p className="text-sm text-text-primary">{n.title}</p>
                          <p className="text-xs text-text-secondary mt-0.5">{n.message}</p>
                          <p className="text-xs text-text-secondary/60 mt-1">
                            {n.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          onClick={toggleChat}
          className="w-9 h-9 rounded-lg bg-neon/10 hover:bg-neon/20 flex items-center justify-center text-neon transition-colors"
        >
          <Sparkles size={18} />
        </button>

        <div className="w-px h-6 bg-border-subtle mx-1" />

        <button onClick={() => void handleSignOut()} title="Sign out" className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-surface-highlight transition-colors">
          <img src={user?.user_metadata?.avatar_url || '/images/avatar-1.jpg'} alt="User" className="w-7 h-7 rounded-full object-cover" />
          <span className="hidden xl:inline text-xs text-text-secondary">Sign out</span>
        </button>
      </div>
    </header>
  );
}

/* ─── KPI Cards ─── */
function KPICards({ metrics }: { metrics?: DashboardMetrics }) {
  const conversion = metrics?.totals.users
    ? (metrics.totals.purchases / metrics.totals.users) * 100
    : 0;
  const cards = metrics ? [
    { label: 'Revenue', value: `$${metrics.totals.revenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`, trend: 'up', detail: 'Tracked purchases', icon: DollarSign, color: '#BFFF00' },
    { label: 'Active Users', value: metrics.totals.users.toLocaleString(), trend: 'up', detail: 'Unique identified users', icon: Users, color: '#00F0FF' },
    { label: 'Events', value: metrics.totals.events.toLocaleString(), trend: 'up', detail: 'Events in selected range', icon: Activity, color: '#BFFF00' },
    { label: 'Conversion', value: `${conversion.toFixed(2)}%`, trend: conversion > 0 ? 'up' : 'down', detail: `${metrics.totals.purchases.toLocaleString()} purchases`, icon: TrendingUp, color: '#FF0055' },
  ] : [
    { label: 'Projected LTV', value: '+12.5%', trend: 'up', detail: '$892 avg', icon: TrendingUp, color: '#BFFF00' },
    { label: 'Active Users', value: '24.8K', trend: 'up', detail: '+8.2% this week', icon: Users, color: '#00F0FF' },
    { label: 'MRR', value: '$142K', trend: 'up', detail: '+$12K vs last month', icon: DollarSign, color: '#BFFF00' },
    { label: 'Conversion', value: '3.42%', trend: 'down', detail: '-0.1% from peak', icon: Activity, color: '#FF0055' },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card, index) => (
        <motion.div
          key={card.label}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.1, duration: 0.5 }}
          className="glass rounded-xl p-5 border border-border-subtle hover:border-white/15 transition-all duration-300"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider text-text-secondary">{card.label}</span>
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${card.color}15` }}>
              <card.icon size={16} style={{ color: card.color }} />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-text-primary">{card.value}</span>
            {card.trend === 'up' ? (
              <ArrowUpRight size={16} className="text-neon" />
            ) : (
              <ArrowDownRight size={16} className="text-magenta" />
            )}
          </div>
          <p className="text-xs text-text-secondary mt-1">{card.detail}</p>
        </motion.div>
      ))}
    </div>
  );
}

/* ─── Main Chart ─── */
function MainChart({ metrics }: { metrics?: DashboardMetrics }) {
  const chartData = metrics?.series.length
    ? metrics.series.map((point) => ({
        month: new Date(`${point.date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        actual: Number(point.revenue),
        predicted: Number(point.revenue) * 1.08,
      }))
    : ltvData;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3, duration: 0.6 }}
      className="glass rounded-xl p-6 border border-border-subtle"
    >
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-display text-lg text-text-primary">Predicted LTV Trajectory</h3>
          <p className="text-sm text-text-secondary">Actual vs. AI-predicted lifetime value</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="w-3 h-0.5 bg-cyan rounded-full" />
            <span className="text-xs text-text-secondary">Actual</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-0.5 bg-neon rounded-full" />
            <span className="text-xs text-text-secondary">Predicted</span>
          </div>
          <button className="p-2 rounded-lg hover:bg-surface-highlight text-text-secondary">
            <Download size={16} />
          </button>
        </div>
      </div>

      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="colorActual" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#00F0FF" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#00F0FF" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="colorPredicted" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#BFFF00" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#BFFF00" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis dataKey="month" stroke="#A1A1AA" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke="#A1A1AA" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#12121A',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '8px',
                color: '#F4F4F5',
              }}
              formatter={(value: number) => [`$${value}`, '']}
            />
            <Area type="monotone" dataKey="actual" stroke="#00F0FF" strokeWidth={2} fill="url(#colorActual)" />
            <Area type="monotone" dataKey="predicted" stroke="#BFFF00" strokeWidth={2} strokeDasharray="5 5" fill="url(#colorPredicted)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </motion.div>
  );
}

/* ─── Funnel Chart ─── */
function FunnelChart({ metrics }: { metrics?: DashboardMetrics }) {
  const liveFunnel = metrics?.funnel.length
    ? metrics.funnel.map((item, index) => ({
        stage: item.stage.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
        count: Number(item.count),
        color: index < 2 ? '#00F0FF' : '#BFFF00',
      }))
    : funnelData;
  const maxCount = Math.max(liveFunnel[0]?.count || 0, 1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4, duration: 0.6 }}
      className="glass rounded-xl p-6 border border-border-subtle"
    >
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="font-display text-lg text-text-primary">Conversion Funnel</h3>
          <p className="text-sm text-text-secondary">User journey from visit to retention</p>
        </div>
        <button className="p-2 rounded-lg hover:bg-surface-highlight text-text-secondary">
          <Filter size={16} />
        </button>
      </div>

      <div className="space-y-3">
        {liveFunnel.map((stage, index) => {
          const width = (stage.count / maxCount) * 100;
          const prevCount = index > 0 ? liveFunnel[index - 1].count : stage.count;
          const conversion = ((stage.count / prevCount) * 100).toFixed(1);

          return (
            <div key={stage.stage} className="group">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-text-primary">{stage.stage}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-text-secondary font-mono">{stage.count.toLocaleString()}</span>
                  {index > 0 && (
                    <span className="text-xs text-neon font-mono">{conversion}%</span>
                  )}
                </div>
              </div>
              <div className="h-8 bg-surface rounded-lg overflow-hidden relative">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${width}%` }}
                  transition={{ delay: 0.5 + index * 0.1, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-lg"
                  style={{
                    background: `linear-gradient(90deg, ${stage.color}40, ${stage.color}20)`,
                    borderRight: `2px solid ${stage.color}`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

/* ─── Channel Distribution ─── */
function ChannelChart({ metrics }: { metrics?: DashboardMetrics }) {
  const totalChannels = metrics?.channels.reduce((sum, channel) => sum + Number(channel.value), 0) || 0;
  const palette = ['#BFFF00', '#00F0FF', '#FF0055', '#7C3AED', '#A1A1AA', '#F59E0B', '#10B981', '#3B82F6'];
  const liveChannels = metrics?.channels.length
    ? metrics.channels.map((channel, index) => ({
        name: channel.name,
        value: totalChannels ? Math.round((Number(channel.value) / totalChannels) * 1000) / 10 : 0,
        color: palette[index % palette.length],
      }))
    : channelData;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5, duration: 0.6 }}
      className="glass rounded-xl p-6 border border-border-subtle"
    >
      <h3 className="font-display text-lg text-text-primary mb-1">Channel Mix</h3>
      <p className="text-sm text-text-secondary mb-6">Revenue attribution by channel</p>

      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <RePieChart>
            <Pie
            data={liveChannels}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={75}
              paddingAngle={4}
              dataKey="value"
            >
              {liveChannels.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: '#12121A',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '8px',
                color: '#F4F4F5',
              }}
              formatter={(value: number) => [`${value}%`, '']}
            />
          </RePieChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-4">
        {liveChannels.map((ch) => (
          <div key={ch.name} className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ch.color }} />
            <span className="text-xs text-text-secondary">{ch.name}</span>
            <span className="text-xs text-text-primary font-mono ml-auto">{ch.value}%</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/* ─── Activity Feed ─── */
function ActivityFeed() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.6, duration: 0.6 }}
      className="glass rounded-xl p-6 border border-border-subtle"
    >
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-display text-lg text-text-primary">Recent Activity</h3>
        <button className="text-xs text-neon hover:underline">View all</button>
      </div>

      <div className="space-y-4">
        {recentActivity.map((activity) => (
          <div key={activity.id} className="flex items-start gap-3 group">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${activity.color}15` }}
            >
              <activity.icon size={16} style={{ color: activity.color }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-text-primary group-hover:text-neon transition-colors">
                {activity.message}
              </p>
              <p className="text-xs text-text-secondary mt-0.5">{activity.detail}</p>
            </div>
            <span className="text-xs text-text-secondary/60 shrink-0">{activity.time}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/* ─── Active Experiments ─── */
function ActiveExperiments() {
  const experiments = [
    { id: 42, name: 'Headline V2 vs Control', status: 'running', variant: 'B', lift: '+23%', visitors: '12.4K' },
    { id: 43, name: 'Pricing Tier Test', status: 'running', variant: 'A', lift: '+8%', visitors: '8.2K' },
    { id: 41, name: 'CTA Color Change', status: 'completed', variant: 'B', lift: '+15%', visitors: '20.1K' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.7, duration: 0.6 }}
      className="glass rounded-xl p-6 border border-border-subtle"
    >
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-display text-lg text-text-primary">Active Experiments</h3>
        <button className="p-2 rounded-lg hover:bg-surface-highlight text-text-secondary">
          <MoreHorizontal size={16} />
        </button>
      </div>

      <div className="space-y-3">
        {experiments.map((exp) => (
          <div
            key={exp.id}
            className="flex items-center justify-between p-4 rounded-lg bg-surface/50 hover:bg-surface-highlight transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-neon/10 flex items-center justify-center">
                <FlaskConical size={18} className="text-neon" />
              </div>
              <div>
                <p className="text-sm text-text-primary group-hover:text-neon transition-colors">
                  #{exp.id} {exp.name}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      exp.status === 'running' ? 'bg-neon animate-pulse' : 'bg-text-secondary'
                    }`}
                  />
                  <span className="text-xs text-text-secondary capitalize">{exp.status}</span>
                  <span className="text-xs text-text-secondary/40">|</span>
                  <span className="text-xs text-text-secondary">{exp.visitors} visitors</span>
                </div>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-mono text-neon font-medium">{exp.lift}</p>
              <p className="text-xs text-text-secondary">Variant {exp.variant}</p>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function AIInsights({ projectId }: { projectId: string | null }) {
  const { anomalies, actions, loading, error, analyze, approve, dismiss } = useAIInsights(projectId);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState('');

  const runAnalysis = async () => {
    setWorking(true);
    setNotice('');
    try {
      const result = await analyze();
      setNotice(`Found ${result.anomalies_detected} anomalies and created ${result.recommendations_created} recommendations.`);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : 'Analysis failed.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl p-6 border border-border-subtle"
    >
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="font-display text-lg text-text-primary">AI Insights</h3>
          <p className="text-sm text-text-secondary">Statistical detection with approval-gated actions</p>
        </div>
        <button disabled={working || isDemoMode || !projectId} onClick={() => void runAnalysis()} className="flex items-center gap-2 bg-neon/10 text-neon px-3 py-2 rounded-lg text-xs disabled:opacity-50">
          <Sparkles size={14} /> {working ? 'Analyzing…' : 'Analyze now'}
        </button>
      </div>
      {(error || notice) && <p className={`text-xs mb-4 ${error ? 'text-magenta' : 'text-neon'}`}>{error || notice}</p>}
      {loading && <p className="text-xs text-text-secondary">Loading insights…</p>}
      {!loading && anomalies.length === 0 && actions.length === 0 && (
        <p className="text-sm text-text-secondary">No anomalies or pending recommendations.</p>
      )}
      <div className="space-y-3">
        {anomalies.slice(0, 3).map((anomaly) => (
          <div key={anomaly.id} className="rounded-lg bg-surface/60 p-3 flex items-start gap-3">
            <Shield size={16} className={anomaly.severity === 'high' ? 'text-magenta' : 'text-cyan'} />
            <div>
              <p className="text-sm text-text-primary capitalize">{anomaly.metric} anomaly</p>
              <p className="text-xs text-text-secondary">
                Observed {Number(anomaly.observed_value).toFixed(1)} vs {Number(anomaly.expected_value).toFixed(1)} expected · z={Number(anomaly.z_score).toFixed(2)}
              </p>
            </div>
          </div>
        ))}
        {actions.map((action) => (
          <div key={action.id} className="rounded-lg border border-neon/15 bg-neon/5 p-4">
            <p className="text-sm text-text-primary">{action.rationale}</p>
            <div className="flex gap-2 mt-3">
              <button onClick={() => void approve(action.id)} className="bg-neon text-canvas rounded-md px-3 py-1.5 text-xs font-medium">Approve</button>
              <button onClick={() => void dismiss(action.id)} className="border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-secondary">Dismiss</button>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/* ─── AI Chat ─── */
function AIChat() {
  const { chatOpen, toggleChat } = useStore();
  const selectedProjectId = useStore((state) => state.selectedProjectId);
  const setCurrentPage = useStore((state) => state.setCurrentPage);
  const { projects } = useWorkspace();
  const projectId = selectedProjectId || projects[0]?.id || null;
  const [messages, setMessages] = useState<ChatMessage[]>(chatMessages);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [conversationId, setConversationId] = useState<string>();

  const handleSend = async () => {
    const question = input.trim();
    if (!question || isTyping) return;

    const userMsg: ChatMessage = { id: Date.now(), role: 'user', content: question };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      if (!projectId || isDemoMode) {
        throw new Error('Connect Supabase and select a project to use live Nebula AI.');
      }
      const { data, error } = await supabase.functions.invoke('nebula-ai', {
        body: {
          project_id: projectId,
          message: question,
          conversation_id: conversationId,
        },
      });
      if (error) throw error;
      captureProductEvent('nebula_ai_question_answered', { project_id: projectId });
      setConversationId(data.conversation_id);
      const aiMsg: ChatMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        content: data.answer,
        highlights: data.highlights,
        actions: data.suggested_actions,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (reason) {
      captureException(reason, { feature: 'nebula_ai_chat', project_id: projectId });
      setMessages((prev) => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        content: reason instanceof Error ? reason.message : 'Nebula AI is temporarily unavailable.',
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const followAction = (action: NonNullable<ChatMessage['actions']>[number]['action']) => {
    const page = action === 'open_funnels'
      ? 'funnels'
      : action === 'open_experiments'
        ? 'experiments'
        : action === 'open_sources'
          ? 'sources'
          : 'dashboard';
    setCurrentPage(page);
    toggleChat();
  };

  return (
    <AnimatePresence>
      {chatOpen && (
        <motion.div
          initial={{ opacity: 0, x: 300 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 300 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="fixed right-4 bottom-4 top-20 w-96 glass-strong rounded-2xl border border-border-subtle shadow-2xl z-50 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-neon/20 flex items-center justify-center">
                <Bot size={18} className="text-neon" />
              </div>
              <div>
                <p className="text-sm font-medium text-text-primary">Nebula AI</p>
                <p className="text-xs text-neon">Online</p>
              </div>
            </div>
            <button
              onClick={toggleChat}
              className="w-7 h-7 rounded-lg hover:bg-surface-highlight flex items-center justify-center text-text-secondary"
            >
              <X size={16} />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-lg bg-neon/20 flex items-center justify-center shrink-0 mt-1">
                    <Bot size={14} className="text-neon" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] px-4 py-3 rounded-xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-neon/20 text-text-primary rounded-br-sm'
                      : 'bg-surface text-text-primary rounded-bl-sm'
                  }`}
                >
                  {msg.content}
                  {msg.highlights && msg.highlights.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {msg.highlights.map((highlight) => (
                        <div key={`${highlight.label}-${highlight.value}`} className="rounded-lg bg-canvas/50 p-2">
                          <p className="text-[10px] text-text-secondary">{highlight.label}</p>
                          <p className={`text-xs font-mono ${
                            highlight.sentiment === 'positive' ? 'text-neon' :
                            highlight.sentiment === 'negative' ? 'text-magenta' : 'text-cyan'
                          }`}>{highlight.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.actions && msg.actions.some((action) => action.action !== 'none') && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {msg.actions.filter((action) => action.action !== 'none').map((action) => (
                        <button
                          key={`${action.action}-${action.label}`}
                          onClick={() => followAction(action.action)}
                          className="rounded-full border border-neon/30 px-2.5 py-1 text-[10px] text-neon hover:bg-neon/10"
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {msg.role === 'user' && (
                  <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 mt-1">
                    <img src="/images/avatar-1.jpg" alt="User" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>
            ))}
            {isTyping && (
              <div className="flex gap-2">
                <div className="w-7 h-7 rounded-lg bg-neon/20 flex items-center justify-center shrink-0">
                  <Bot size={14} className="text-neon" />
                </div>
                <div className="bg-surface px-4 py-3 rounded-xl rounded-bl-sm">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 rounded-full bg-text-secondary animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 rounded-full bg-text-secondary animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 rounded-full bg-text-secondary animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="p-4 border-t border-border-subtle">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleSend()}
                placeholder="Ask about your data..."
                className="flex-1 bg-surface border border-border-subtle rounded-lg px-4 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon/50 transition-colors"
              />
              <button
                onClick={() => void handleSend()}
                disabled={!input.trim()}
                className="w-10 h-10 rounded-lg bg-neon text-canvas flex items-center justify-center hover:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send size={16} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function DataSourcesPage() {
  const selectedProjectId = useStore((state) => state.selectedProjectId);
  const { projects } = useWorkspace();
  const projectId = selectedProjectId || projects[0]?.id || null;
  const { keys, loading, error, create, revoke } = useProjectApiKeys(projectId);
  const [keyName, setKeyName] = useState('Production');
  const [createdKey, setCreatedKey] = useState('');
  const [actionError, setActionError] = useState('');
  const [working, setWorking] = useState(false);
  const [importResult, setImportResult] = useState('');
  const endpoint = `${import.meta.env.VITE_SUPABASE_URL || 'https://YOUR_PROJECT.supabase.co'}/functions/v1/ingest-events`;

  const createKey = async () => {
    setWorking(true);
    setActionError('');
    try {
      setCreatedKey(await create(keyName));
      captureProductEvent('project_api_key_created', { project_id: projectId, key_name: keyName });
    } catch (reason) {
      captureException(reason, { feature: 'api_key_create', project_id: projectId });
      setActionError(reason instanceof Error ? reason.message : 'Could not create API key.');
    } finally {
      setWorking(false);
    }
  };

  const curlExample = `curl -X POST '${endpoint}' \\
  -H 'Authorization: Bearer ${createdKey || 'neb_live_YOUR_KEY'}' \\
  -H 'Content-Type: application/json' \\
  -d '{"events":[{"event_name":"signup","external_id":"evt_123","user_key":"user_42","properties":{"channel":"Organic"}}]}'`;

  const importCsv = async (file: File) => {
    if (!projectId) return;
    setWorking(true);
    setActionError('');
    setImportResult('');
    try {
      const events = parseEventCsv(await file.text());
      const { data, error: importError } = await supabase.rpc('import_event_batch', {
        target_project: projectId,
        event_batch: events,
      });
      if (importError) throw importError;
      const result = data as { accepted?: number; duplicates?: number };
      setImportResult(`Imported ${result.accepted || 0} events${result.duplicates ? `; skipped ${result.duplicates} duplicates` : ''}.`);
      captureProductEvent('csv_events_imported', {
        project_id: projectId,
        accepted: result.accepted || 0,
        duplicates: result.duplicates || 0,
      });
    } catch (reason) {
      captureException(reason, { feature: 'csv_import', project_id: projectId });
      setActionError(reason instanceof Error ? reason.message : 'CSV import failed.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl text-text-primary">API & Data Sources</h1>
        <p className="text-sm text-text-secondary mt-1">Send product events securely to your selected project.</p>
      </div>

      {isDemoMode && (
        <div className="glass rounded-xl border border-cyan/20 p-4 text-sm text-text-secondary">
          API-key creation is disabled in demo mode. Configure Supabase to activate ingestion.
        </div>
      )}

      <div className="glass rounded-xl border border-border-subtle p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-neon/10 flex items-center justify-center"><KeyRound size={18} className="text-neon" /></div>
          <div>
            <h2 className="font-display text-lg text-text-primary">Project API keys</h2>
            <p className="text-xs text-text-secondary">Keys are shown once. Store them in a server-side secret manager.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input value={keyName} onChange={(event) => setKeyName(event.target.value)} maxLength={80} className="flex-1 bg-surface border border-border-subtle rounded-lg px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-neon/50" />
          <button disabled={working || isDemoMode || !projectId} onClick={() => void createKey()} className="bg-neon text-canvas px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50">
            {working ? 'Creating…' : 'Generate key'}
          </button>
        </div>
        {(error || actionError) && <p role="alert" className="text-sm text-magenta mt-3">{error || actionError}</p>}
        {createdKey && (
          <div className="mt-4 rounded-lg bg-canvas border border-neon/20 p-4">
            <p className="text-xs text-neon mb-2">Copy this key now—it cannot be retrieved again.</p>
            <div className="flex items-center gap-2">
              <code className="text-xs text-text-primary break-all flex-1">{createdKey}</code>
              <button onClick={() => void navigator.clipboard.writeText(createdKey)} aria-label="Copy API key" className="p-2 text-text-secondary hover:text-neon"><Copy size={16} /></button>
            </div>
          </div>
        )}
        <div className="mt-5 space-y-2">
          {loading && <p className="text-xs text-text-secondary">Loading keys…</p>}
          {keys.map((key) => (
            <div key={key.id} className="flex items-center justify-between bg-surface/60 rounded-lg p-3">
              <div>
                <p className="text-sm text-text-primary">{key.name}</p>
                <p className="text-xs font-mono text-text-secondary">{key.key_prefix}•••••• · {key.revoked_at ? 'Revoked' : key.last_used_at ? `Used ${new Date(key.last_used_at).toLocaleDateString()}` : 'Never used'}</p>
              </div>
              {!key.revoked_at && <button onClick={() => void revoke(key.id)} aria-label={`Revoke ${key.name}`} className="p-2 text-text-secondary hover:text-magenta"><Trash2 size={16} /></button>}
            </div>
          ))}
        </div>
      </div>

      <div className="glass rounded-xl border border-border-subtle p-6">
        <h2 className="font-display text-lg text-text-primary mb-2">Send your first event</h2>
        <p className="text-sm text-text-secondary mb-4">The endpoint accepts one event or batches of up to 100.</p>
        <div className="relative">
          <pre className="bg-canvas rounded-lg border border-border-subtle p-4 overflow-x-auto text-xs text-cyan">{curlExample}</pre>
          <button onClick={() => void navigator.clipboard.writeText(curlExample)} aria-label="Copy curl example" className="absolute right-3 top-3 p-2 rounded-md bg-surface text-text-secondary hover:text-neon"><Copy size={15} /></button>
        </div>
      </div>

      <div className="glass rounded-xl border border-border-subtle p-6">
        <h2 className="font-display text-lg text-text-primary mb-2">Import CSV events</h2>
        <p className="text-sm text-text-secondary mb-4">
          Required column: <code>event_name</code>. Optional: <code>external_id</code>, <code>user_key</code>, <code>occurred_at</code>, <code>channel</code>, <code>revenue</code>, and <code>properties_json</code>.
        </p>
        <label className="inline-flex cursor-pointer items-center gap-2 bg-neon text-canvas px-4 py-2.5 rounded-lg text-sm font-medium">
          <Database size={16} />
          {working ? 'Importing…' : 'Choose CSV'}
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={working || isDemoMode}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importCsv(file);
              event.target.value = '';
            }}
          />
        </label>
        {importResult && <p role="status" className="text-sm text-neon mt-3">{importResult}</p>}
      </div>
    </div>
  );
}

function BillingPage() {
  const { workspace } = useWorkspace();
  const { overview, loading, error, checkout, openPortal } = useBilling(workspace?.id || null);
  const workspaceId = workspace?.id;
  const [working, setWorking] = useState('');
  const [actionError, setActionError] = useState('');
  const checkoutStarted = useRef(false);
  const query = new URLSearchParams(window.location.search);
  const requestedPlan = query.get('plan');
  const requestedInterval = query.get('interval') === 'month' ? 'month' : 'year';

  const startCheckout = useCallback(async (plan: 'starter' | 'growth', interval: 'month' | 'year') => {
    setWorking(plan);
    setActionError('');
    try {
      captureProductEvent('checkout_started', { workspace_id: workspaceId, plan, interval });
      await checkout(plan, interval);
    } catch (reason) {
      captureException(reason, { feature: 'stripe_checkout', plan, interval });
      setActionError(reason instanceof Error ? reason.message : 'Unable to open checkout.');
      setWorking('');
    }
  }, [checkout, workspaceId]);

  useEffect(() => {
    if (
      !checkoutStarted.current &&
      workspaceId &&
      (requestedPlan === 'starter' || requestedPlan === 'growth') &&
      !isDemoMode
    ) {
      checkoutStarted.current = true;
      void startCheckout(requestedPlan, requestedInterval);
    }
  }, [requestedInterval, requestedPlan, startCheckout, workspaceId]);

  const usagePercent = overview?.entitlements.event_limit
    ? Math.min((overview.usage.events / overview.entitlements.event_limit) * 100, 100)
    : 0;
  const billingPlans = [
    { id: 'starter' as const, name: 'Starter', monthly: 49, annual: 39, events: '10K events', sources: '2 sources' },
    { id: 'growth' as const, name: 'Growth', monthly: 149, annual: 119, events: '100K events', sources: '10 sources' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-2xl text-text-primary">Billing & Usage</h1>
          <p className="text-sm text-text-secondary mt-1">Manage your subscription and workspace limits.</p>
        </div>
        {overview?.subscription?.stripe_customer_id && (
          <button onClick={() => void openPortal()} className="flex items-center gap-2 glass px-4 py-2 rounded-lg text-sm text-text-secondary hover:text-text-primary">
            Manage billing <ExternalLink size={14} />
          </button>
        )}
      </div>

      {(error || actionError) && <div role="alert" className="glass border border-magenta/30 rounded-lg p-3 text-sm text-magenta">{error || actionError}</div>}
      {loading && <p className="text-sm text-text-secondary">Loading billing details…</p>}

      {overview && (
        <div className="glass rounded-xl border border-border-subtle p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-xs uppercase tracking-wider text-text-secondary">Current plan</p>
              <p className="font-display text-2xl text-text-primary capitalize mt-1">{overview.workspace.plan}</p>
            </div>
            <span className="rounded-full bg-neon/10 px-3 py-1 text-xs text-neon capitalize">
              {overview.subscription.status || 'Free'}
            </span>
          </div>
          <div>
            <div className="flex justify-between text-xs mb-2">
              <span className="text-text-secondary">Monthly events</span>
              <span className="font-mono text-text-primary">{overview.usage.events.toLocaleString()} / {overview.entitlements.event_limit.toLocaleString()}</span>
            </div>
            <div className="h-2 rounded-full bg-surface overflow-hidden">
              <div className="h-full bg-neon rounded-full" style={{ width: `${usagePercent}%` }} />
            </div>
          </div>
          <p className="text-xs text-text-secondary mt-4">
            AI requests: {overview.usage.ai_requests.toLocaleString()} / {overview.entitlements.ai_request_limit.toLocaleString()}
            {overview.subscription.cancel_at_period_end && overview.subscription.current_period_end
              ? ` · Cancels ${new Date(overview.subscription.current_period_end).toLocaleDateString()}`
              : ''}
          </p>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5">
        {billingPlans.map((plan) => (
          <div key={plan.id} className={`glass rounded-xl border p-6 ${overview?.workspace.plan === plan.id ? 'border-neon/50' : 'border-border-subtle'}`}>
            <h2 className="font-display text-xl text-text-primary">{plan.name}</h2>
            <p className="text-sm text-text-secondary mt-2">{plan.events} · {plan.sources}</p>
            <div className="flex items-end gap-1 mt-5">
              <span className="font-display text-3xl text-text-primary">${plan.monthly}</span>
              <span className="text-sm text-text-secondary mb-1">/month</span>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-5">
              <button disabled={Boolean(working) || isDemoMode} onClick={() => void startCheckout(plan.id, 'month')} className="glass rounded-lg py-2 text-xs text-text-primary disabled:opacity-50">
                Monthly
              </button>
              <button disabled={Boolean(working) || isDemoMode} onClick={() => void startCheckout(plan.id, 'year')} className="bg-neon text-canvas rounded-lg py-2 text-xs font-medium disabled:opacity-50">
                ${plan.annual}/mo annual
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsPage() {
  const { workspace } = useWorkspace();
  const { preferences, loading, error, save } = useEmailPreferences(workspace?.id || null);
  const [notice, setNotice] = useState('');

  const togglePreference = async (key: 'weekly_reports_enabled' | 'anomaly_alerts_enabled' | 'billing_alerts_enabled') => {
    if (!preferences) return;
    setNotice('');
    try {
      const nextValue = !preferences[key];
      await save({ [key]: nextValue });
      captureProductEvent('email_preference_changed', {
        workspace_id: workspace?.id,
        preference: key,
        enabled: nextValue,
      });
      setNotice('Email preferences saved.');
    } catch (reason) {
      captureException(reason, { feature: 'email_preferences', workspace_id: workspace?.id });
      setNotice(reason instanceof Error ? reason.message : 'Could not save email preferences.');
    }
  };

  const options = [
    {
      key: 'weekly_reports_enabled' as const,
      title: 'Weekly executive reports',
      description: 'A concise Monday digest with growth, revenue, channels, and anomalies.',
    },
    {
      key: 'anomaly_alerts_enabled' as const,
      title: 'Anomaly alerts',
      description: 'Critical conversion or revenue changes detected by Nebula AI.',
    },
    {
      key: 'billing_alerts_enabled' as const,
      title: 'Billing and usage alerts',
      description: 'Subscription, quota, and payment-status notifications.',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl text-text-primary">Settings</h1>
        <p className="text-sm text-text-secondary mt-1">Control launch-critical communication and workspace preferences.</p>
      </div>

      <div className="glass rounded-xl border border-border-subtle p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-neon/10 flex items-center justify-center">
            <Mail size={18} className="text-neon" />
          </div>
          <div>
            <h2 className="font-display text-lg text-text-primary">Email notifications</h2>
            <p className="text-xs text-text-secondary">These preferences are respected by the weekly report and alert functions.</p>
          </div>
        </div>

        {loading && <p className="text-sm text-text-secondary">Loading preferences…</p>}
        {(error || notice) && <p className={`text-sm mb-4 ${error || notice.includes('Could') ? 'text-magenta' : 'text-neon'}`}>{error || notice}</p>}

        <div className="space-y-3">
          {options.map((option) => {
            const enabled = preferences?.[option.key] ?? true;
            return (
              <button
                key={option.key}
                disabled={!preferences || loading || isDemoMode}
                onClick={() => void togglePreference(option.key)}
                className="w-full flex items-center justify-between gap-4 rounded-lg bg-surface/60 p-4 text-left disabled:opacity-50"
              >
                <span>
                  <span className="block text-sm text-text-primary">{option.title}</span>
                  <span className="block text-xs text-text-secondary mt-1">{option.description}</span>
                </span>
                <span className={`relative h-6 w-11 rounded-full transition-colors ${enabled ? 'bg-neon' : 'bg-border-subtle'}`}>
                  <span className={`absolute top-1 h-4 w-4 rounded-full bg-canvas transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ─── Dashboard Content ─── */
function DashboardContent({
  dashboardData,
}: {
  dashboardData: ReturnType<typeof useDashboardMetrics>;
}) {
  const { currentPage } = useStore();
  const { metrics, loading, error } = dashboardData;
  const projectId = dashboardData.projectId;
  const liveMetrics = metrics.totals.events > 0 || metrics.series.length > 0 ? metrics : undefined;

  if (currentPage === 'funnels') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl text-text-primary">Conversion Funnels</h1>
          <button className="bg-neon text-canvas px-4 py-2 rounded-lg text-sm font-medium hover:scale-[0.98] transition-transform">
            Create Funnel
          </button>
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <FunnelChart metrics={liveMetrics} />
          <ChannelChart metrics={liveMetrics} />
        </div>
      </div>
    );
  }

  if (currentPage === 'experiments') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl text-text-primary">A/B Tests</h1>
          <button className="bg-neon text-canvas px-4 py-2 rounded-lg text-sm font-medium hover:scale-[0.98] transition-transform">
            New Experiment
          </button>
        </div>
        <ActiveExperiments />
        <div className="glass rounded-xl p-6 border border-border-subtle">
          <h3 className="font-display text-lg text-text-primary mb-4">Experiment History</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-text-secondary">
                  <th className="text-left py-3 font-medium">ID</th>
                  <th className="text-left py-3 font-medium">Name</th>
                  <th className="text-left py-3 font-medium">Status</th>
                  <th className="text-left py-3 font-medium">Winner</th>
                  <th className="text-left py-3 font-medium">Lift</th>
                  <th className="text-left py-3 font-medium">Visitors</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { id: 41, name: 'CTA Color Change', status: 'Completed', winner: 'Variant B', lift: '+15%', visitors: '20.1K' },
                  { id: 40, name: 'Pricing Page Redesign', status: 'Completed', winner: 'Variant A', lift: '+7%', visitors: '15.3K' },
                  { id: 39, name: 'Signup Flow Simplification', status: 'Completed', winner: 'Variant B', lift: '+22%', visitors: '28.7K' },
                  { id: 38, name: 'Email Subject Lines', status: 'Completed', winner: 'Variant A', lift: '+11%', visitors: '45.2K' },
                ].map((exp) => (
                  <tr key={exp.id} className="border-b border-border-subtle/50 hover:bg-surface-highlight/50 transition-colors">
                    <td className="py-3 font-mono text-text-secondary">#{exp.id}</td>
                    <td className="py-3 text-text-primary">{exp.name}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-neon/10 text-neon">
                        <span className="w-1.5 h-1.5 rounded-full bg-neon" />
                        {exp.status}
                      </span>
                    </td>
                    <td className="py-3 text-text-primary">{exp.winner}</td>
                    <td className="py-3 text-neon font-mono">{exp.lift}</td>
                    <td className="py-3 text-text-secondary font-mono">{exp.visitors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (currentPage === 'datalab') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl text-text-primary">SQL Lab</h1>
          <div className="flex gap-2">
            <button className="glass px-4 py-2 rounded-lg text-sm text-text-secondary hover:text-text-primary transition-colors">
              Save Query
            </button>
            <button className="bg-neon text-canvas px-4 py-2 rounded-lg text-sm font-medium hover:scale-[0.98] transition-transform">
              Run Query
            </button>
          </div>
        </div>
        <div className="glass rounded-xl border border-border-subtle overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2 border-b border-border-subtle bg-surface/50">
            <Database size={14} className="text-neon" />
            <span className="text-xs text-text-secondary font-mono">nebula_prod</span>
            <span className="text-text-secondary/30">|</span>
            <span className="text-xs text-neon font-mono">Connected</span>
          </div>
          <div className="p-4">
            <textarea
              className="w-full h-48 bg-transparent text-text-primary font-mono text-sm resize-none focus:outline-none"
              defaultValue={`SELECT 
  DATE(created_at) as date,
  COUNT(*) as signups,
  SUM(CASE WHEN activated THEN 1 ELSE 0 END) as activations,
  ROUND(activations * 100.0 / signups, 2) as activation_rate
FROM users 
WHERE created_at >= NOW() - INTERVAL '30 days'
GROUP BY DATE(created_at)
ORDER BY date DESC
LIMIT 10;`}
            />
          </div>
        </div>
        <div className="glass rounded-xl p-6 border border-border-subtle">
          <h3 className="font-display text-lg text-text-primary mb-4">Query Results</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-text-secondary">
                  <th className="text-left py-3 font-medium font-mono">date</th>
                  <th className="text-left py-3 font-medium font-mono">signups</th>
                  <th className="text-left py-3 font-medium font-mono">activations</th>
                  <th className="text-left py-3 font-medium font-mono">activation_rate</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {[
                  { date: '2026-07-08', signups: 342, activations: 287, rate: '83.92' },
                  { date: '2026-07-07', signups: 398, activations: 312, rate: '78.39' },
                  { date: '2026-07-06', signups: 415, activations: 341, rate: '82.17' },
                  { date: '2026-07-05', signups: 287, activations: 231, rate: '80.49' },
                  { date: '2026-07-04', signups: 312, activations: 268, rate: '85.90' },
                ].map((row, i) => (
                  <tr key={i} className="border-b border-border-subtle/50 hover:bg-surface-highlight/50 transition-colors">
                    <td className="py-3 text-text-primary">{row.date}</td>
                    <td className="py-3 text-cyan">{row.signups}</td>
                    <td className="py-3 text-neon">{row.activations}</td>
                    <td className="py-3 text-text-secondary">{row.rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (currentPage === 'sources') {
    return <DataSourcesPage />;
  }

  if (currentPage === 'billing') {
    return <BillingPage />;
  }

  if (currentPage === 'settings') {
    return <SettingsPage />;
  }

  // Default dashboard view
  return (
    <div className="space-y-6">
      {error && <div role="alert" className="glass rounded-lg border border-magenta/30 px-4 py-3 text-sm text-magenta">{error}</div>}
      {loading && <div className="text-xs text-text-secondary">Refreshing analytics…</div>}
      <KPICards metrics={liveMetrics} />

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <MainChart metrics={liveMetrics} />
        </div>
        <ChannelChart metrics={liveMetrics} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <FunnelChart metrics={liveMetrics} />
        <AIInsights projectId={projectId} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <ActivityFeed />
        <ActiveExperiments />
      </div>
    </div>
  );
}

/* ─── Main Dashboard Page ─── */
export default function Dashboard() {
  const { sidebarCollapsed, selectedDateRange, setSelectedDateRange, setCurrentPage } = useStore();
  const dashboardData = useDashboardMetrics();

  useEffect(() => {
    const plan = new URLSearchParams(window.location.search).get('plan');
    if (plan === 'starter' || plan === 'growth' || new URLSearchParams(window.location.search).has('billing')) {
      setCurrentPage('billing');
    }
  }, [setCurrentPage]);

  const exportAnalytics = () => {
    const rows = [
      ['date', 'events', 'users', 'revenue'],
      ...dashboardData.metrics.series.map((point) => [
        point.date,
        point.events,
        point.users,
        point.revenue,
      ]),
    ];
    const csv = rows.map((row) => row.map((value) => JSON.stringify(value)).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nebula-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    captureProductEvent('analytics_exported', {
      project_id: dashboardData.projectId,
      rows: Math.max(rows.length - 1, 0),
      range: selectedDateRange,
    });
  };

  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar />
      <TopBar />

      <main
        className={`pt-16 min-h-screen transition-all duration-300 ${
          sidebarCollapsed ? 'pl-16' : 'pl-64'
        }`}
      >
        <div className="p-6 lg:p-8 max-w-7xl">
          {/* Page header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="font-display text-2xl lg:text-3xl text-text-primary">Dashboard</h1>
              <p className="text-text-secondary text-sm mt-1">
                Welcome back! Here is what is happening with your projects.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 glass border border-border-subtle px-3 py-2 rounded-lg text-sm text-text-secondary">
                <Calendar size={16} />
                <select
                  aria-label="Analytics date range"
                  value={selectedDateRange}
                  onChange={(event) => setSelectedDateRange(event.target.value)}
                  className="bg-transparent text-text-secondary focus:outline-none"
                >
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="90d">Last 90 days</option>
                </select>
              </label>
              <button onClick={exportAnalytics} className="flex items-center gap-2 bg-neon text-canvas px-4 py-2.5 rounded-lg text-sm font-medium hover:scale-[0.98] transition-transform">
                <Download size={16} />
                Export
              </button>
            </div>
          </div>

          <DashboardContent dashboardData={dashboardData} />
        </div>
      </main>

      <AIChat />
    </div>
  );
}
