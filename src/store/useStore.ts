import { create } from 'zustand';

interface User {
  name: string;
  email: string;
  avatar: string;
  role: string;
  plan: string;
}

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  timestamp: Date;
}

interface AppState {
  // Auth
  isAuthenticated: boolean;
  user: User | null;
  login: (user: User) => void;
  logout: () => void;

  // Navigation
  currentPage: string;
  setCurrentPage: (page: string) => void;

  // Sidebar
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;

  // Notifications
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id' | 'timestamp'>) => void;
  markNotificationAsRead: (id: string) => void;

  // Theme
  theme: 'dark';

  // Dashboard data
  selectedDateRange: string;
  setSelectedDateRange: (range: string) => void;
  selectedProjectId: string | null;
  setSelectedProjectId: (projectId: string) => void;

  // AI Chat
  chatOpen: boolean;
  toggleChat: () => void;
}

export const useStore = create<AppState>((set) => ({
  isAuthenticated: true,
  user: {
    name: 'Alex Chen',
    email: 'alex@nebula.ai',
    avatar: '/images/avatar-1.jpg',
    role: 'Admin',
    plan: 'Enterprise',
  },
  login: (user) => set({ isAuthenticated: true, user }),
  logout: () => set({ isAuthenticated: false, user: null }),

  currentPage: 'dashboard',
  setCurrentPage: (page) => set({ currentPage: page }),

  sidebarCollapsed: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  notifications: [
    {
      id: '1',
      title: 'Experiment #42 Completed',
      message: 'Your A/B test has reached statistical significance. Variant B is winning by 23%.',
      type: 'success',
      read: false,
      timestamp: new Date(Date.now() - 1000 * 60 * 5),
    },
    {
      id: '2',
      title: 'Anomaly Detected',
      message: 'Unusual drop in conversion rate from the checkout funnel. Click to investigate.',
      type: 'warning',
      read: false,
      timestamp: new Date(Date.now() - 1000 * 60 * 30),
    },
    {
      id: '3',
      title: 'Weekly Report Ready',
      message: 'Your AI-generated weekly analytics report is now available.',
      type: 'info',
      read: true,
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2),
    },
  ],
  addNotification: (notification) =>
    set((state) => ({
      notifications: [
        { ...notification, id: Math.random().toString(36).substr(2, 9), timestamp: new Date() },
        ...state.notifications,
      ],
    })),
  markNotificationAsRead: (id) =>
    set((state) => ({
      notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    })),

  theme: 'dark',

  selectedDateRange: '7d',
  setSelectedDateRange: (range) => set({ selectedDateRange: range }),
  selectedProjectId: null,
  setSelectedProjectId: (selectedProjectId) => set({ selectedProjectId }),

  chatOpen: false,
  toggleChat: () => set((state) => ({ chatOpen: !state.chatOpen })),
}));
