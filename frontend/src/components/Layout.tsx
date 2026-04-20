import { ReactNode, useState, useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { 
  LayoutDashboard, 
  Gauge, 
  TrendingUp,
  Bell,
  MessageSquare, 
  Settings,
  Menu,
  X,
  Leaf,
  LogOut,
  User,
  ChevronRight,
  AlertTriangle,
  CheckCircle,
  Info,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useAlerts } from '../hooks/useGreenhouse'

interface LayoutProps {
  children: ReactNode
}

const navigation = [
  { name: 'Home', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Sensors', href: '/sensors', icon: Gauge },
  { name: 'Trends', href: '/trends', icon: TrendingUp },
  { name: 'Alerts', href: '/alerts', icon: Bell },
  { name: 'Chatbot', href: '/chatbot', icon: MessageSquare },
  { name: 'Settings', href: '/settings', icon: Settings },
]

function NavLinks({ onClick }: { onClick?: () => void }) {
  const location = useLocation()
  return (
    <>
      {navigation.map((item) => {
        const Icon = item.icon
        const isActive = location.pathname === item.href
        return (
          <Link
            key={item.name}
            to={item.href}
            onClick={onClick}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              isActive
                ? 'bg-green-700 text-white font-medium'
                : 'text-green-100 hover:bg-green-700 hover:text-white'
            }`}
          >
            <Icon className="w-5 h-5" />
            {item.name}
          </Link>
        )
      })}
    </>
  )
}

export default function Layout({ children }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const profileRef = useRef<HTMLDivElement>(null)
  const alertsRef = useRef<HTMLDivElement>(null)

  const { data: alertsData } = useAlerts()
  const alerts: any[] = alertsData?.alerts ?? []
  const alertCount = alerts.length

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false)
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) setAlertsOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const firstName = user?.name?.split(' ')[0] ?? 'User'
  const initials = user?.name
    ?.split(' ')
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() ?? 'U'

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        >
          <div className="fixed inset-0 bg-gray-900/50" />
          <div
            className="fixed inset-y-0 left-0 w-64 bg-green-800 shadow-xl flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-5 border-b border-green-700">
              <div className="flex items-center gap-2">
                <Leaf className="w-7 h-7 text-white" />
                <span className="text-lg font-bold text-white">Greenhouse</span>
              </div>
              <button onClick={() => setSidebarOpen(false)} className="text-green-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              <NavLinks onClick={() => setSidebarOpen(false)} />
            </nav>
            <div className="px-3 py-4 border-t border-green-700">
              <button
                onClick={handleLogout}
                className="flex items-center gap-3 w-full px-4 py-3 text-green-100 hover:bg-green-700 hover:text-white rounded-lg transition-colors"
              >
                <LogOut className="w-5 h-5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
        <div className="flex flex-col flex-1 min-h-0 bg-green-800">
          {/* Logo */}
          <div className="flex items-center gap-2 px-5 py-5 border-b border-green-700 overflow-hidden">
            <Leaf className="w-6 h-6 text-white shrink-0" />
            <span className="text-sm font-bold text-white">Smart Micro-Greenhouse Dashboard</span>
          </div>
          <nav className="flex-1 px-3 py-4 space-y-1">
            <NavLinks />
          </nav>
          {/* Logout */}
          <div className="px-3 py-4 border-t border-green-700">
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-4 py-3 text-green-100 hover:bg-green-700 hover:text-white rounded-lg transition-colors"
            >
              <LogOut className="w-5 h-5" />
              Sign out
            </button>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="lg:pl-64">
        {/* Top header bar */}
        <div className="sticky top-0 z-40 flex items-center justify-between bg-green-800 px-4 py-3 lg:px-6">
          {/* Mobile: hamburger */}
          <button
            onClick={() => setSidebarOpen(true)}
            className="text-white lg:hidden"
          >
            <Menu className="w-6 h-6" />
          </button>
          {/* Desktop: spacer so right-side items stay right-aligned */}
          <div className="hidden lg:block" />
          {/* Right: user info */}
          <div className="flex items-center gap-3">
            {/* ── Alerts bell ── */}
            <div ref={alertsRef} className="relative">
              <button
                onClick={() => { setAlertsOpen(o => !o); setProfileOpen(false) }}
                className="relative text-green-200 hover:text-white transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {alertCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {alertCount > 9 ? '9+' : alertCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 top-10 w-80 bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <h3 className="font-semibold text-gray-900 text-sm">Notifications</h3>
                    {alertCount > 0 && (
                      <span className="text-xs bg-red-100 text-red-700 font-medium px-2 py-0.5 rounded-full">
                        {alertCount} active
                      </span>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-gray-50">
                    {alertCount === 0 ? (
                      <div className="flex flex-col items-center gap-2 py-8 text-gray-400">
                        <CheckCircle className="w-8 h-8 text-green-400" />
                        <p className="text-sm">All clear! No active alerts.</p>
                      </div>
                    ) : (
                      alerts.map((alert: any, i: number) => {
                        const isWarning = alert.severity === 'warning'
                        return (
                          <div key={i} className="flex gap-3 px-4 py-3 hover:bg-gray-50">
                            <div className={`mt-0.5 shrink-0 ${isWarning ? 'text-amber-500' : 'text-red-500'}`}>
                              <AlertTriangle className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-900">{alert.message}</p>
                              {alert.action && (
                                <p className="text-xs text-gray-500 mt-0.5">{alert.action}</p>
                              )}
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                  <div className="px-4 py-3 border-t border-gray-100">
                    <button
                      onClick={() => { setAlertsOpen(false); navigate('/alerts') }}
                      className="w-full flex items-center justify-center gap-1.5 text-sm text-green-700 font-medium hover:text-green-900"
                    >
                      View all alerts <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ── Profile ── */}
            <span className="text-white text-sm hidden sm:block">Hi, {firstName}</span>
            <div ref={profileRef} className="relative">
              <button
                onClick={() => { setProfileOpen(o => !o); setAlertsOpen(false) }}
                className="w-9 h-9 rounded-full bg-amber-500 flex items-center justify-center text-white font-bold text-sm select-none hover:bg-amber-400 transition-colors"
                aria-label="Profile menu"
              >
                {initials}
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 w-64 bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden">
                  {/* User info */}
                  <div className="flex items-center gap-3 px-4 py-4 border-b border-gray-100 bg-gray-50">
                    <div className="w-10 h-10 rounded-full bg-amber-500 flex items-center justify-center text-white font-bold shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{user?.name}</p>
                      <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                    </div>
                  </div>
                  {/* Menu items */}
                  <div className="py-1">
                    <button
                      onClick={() => { setProfileOpen(false); navigate('/settings') }}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <User className="w-4 h-4 text-gray-400" />
                      Profile Settings
                    </button>
                    <button
                      onClick={() => { setProfileOpen(false); navigate('/settings') }}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <Settings className="w-4 h-4 text-gray-400" />
                      Settings
                    </button>
                    <button
                      onClick={() => { setProfileOpen(false); navigate('/chatbot') }}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <Info className="w-4 h-4 text-gray-400" />
                      AI Assistant
                    </button>
                  </div>
                  <div className="border-t border-gray-100 py-1">
                    <button
                      onClick={handleLogout}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Page content */}
        <main className="p-6">{children}</main>
      </div>
    </div>
  )
}

