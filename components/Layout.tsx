
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, Book, CheckSquare, Lightbulb, Menu, X, Settings, 
  Home, Calendar, Music, Bell, Scroll, Flame, HeartHandshake, 
  ChevronRight, PenTool, ClipboardList, BookHeart, BookOpen, Moon, Sun, LogOut, ShieldCheck, MessageSquarePlus,
  Users, CalendarDays, ListOrdered
} from 'lucide-react';
import { Save, Search } from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import { supabase } from '../supabaseClient';

declare const __APP_VERSION__: string;

interface LayoutProps {
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [userEmail, setUserEmail] = React.useState('');
  const [isAdmin, setIsAdmin] = React.useState(false);
  const location = useLocation();
  const { isDark, toggle: toggleDark } = useDarkMode();
  const isBookOfWorshipPage = location.pathname.startsWith('/book-of-worship');

  React.useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user?.email) return;
      setUserEmail(user.email);
      supabase
        .from('user_profiles')
        .select('is_admin')
        .eq('id', user.id)
        .single()
        .then(({ data }) => { if (data?.is_admin) setIsAdmin(true); });
    });
  }, []);

  // Derive display name and initials from email
  const emailPrefix = userEmail.split('@')[0] || '';
  const displayName = emailPrefix
    .replace(/[._-]/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
  const initials = displayName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const isActiveLink = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  // Navigation Structure
  const navGroups = [
    {
      title: 'Overview',
      items: [
        { to: '/', label: 'Home', icon: Home, showOnBottom: true, mobileLabel: 'Home' },
        { to: '/search', label: 'Search', icon: Search, showOnBottom: false },
      ]
    },
    {
      title: 'Pastoral Ministry',
      items: [
        { to: '/hymnal', label: 'Canticles & Hymns', icon: Music, showOnBottom: true, mobileLabel: 'Hymns' },
        { to: '/book-of-worship', label: 'Book of Worship', icon: BookOpen, showOnBottom: false },
        { to: '/song-canvas', label: 'Akan & English Songs', icon: Book, showOnBottom: false },
        { to: '/sermons', label: 'Sermon Builder', icon: Scroll, showOnBottom: false },
        { to: '/service-planner', label: 'Service Planner', icon: ListOrdered, showOnBottom: false },
        { to: '/programs', label: 'Programs Calendar', icon: CalendarDays, showOnBottom: false },
        { to: '/sermon-notes', label: 'Sermon Notes', icon: PenTool, showOnBottom: false },
        { to: '/devotion', label: 'Devotion', icon: Flame, showOnBottom: false },
        { to: '/christian-calendar', label: 'Calendar', icon: Calendar, showOnBottom: false },
        { to: '/members', label: 'Members & Visits', icon: Users, showOnBottom: false },
        { to: '/counseling', label: 'Counseling', icon: HeartHandshake, showOnBottom: false },
        { to: '/ideas', label: 'Ideas Journal', icon: Lightbulb, showOnBottom: false },
        { to: '/diary', label: 'Minister\'s Diary', icon: BookHeart, showOnBottom: false },
        { to: '/john-wesley', label: 'John Wesley', icon: BookOpen, showOnBottom: false },
      ]
    },
    {
      title: 'Administration',
      items: [
        { to: '/tasks', label: 'Tasks', icon: CheckSquare, showOnBottom: true, mobileLabel: 'Tasks' },
        { to: '/reminders', label: 'Reminders', icon: Bell, showOnBottom: true, mobileLabel: 'Alerts' },
        { to: '/meetings', label: 'Meeting Minutes', icon: ClipboardList, showOnBottom: false },
        { to: '/standing-orders', label: 'Constitution', icon: Book, showOnBottom: false },
        { to: '/backup', label: 'Backup & Offline', icon: Save, showOnBottom: false },
        { to: '/settings', label: 'Settings', icon: Settings, showOnBottom: false },
        { to: '/feedback', label: 'Send Feedback', icon: MessageSquarePlus, showOnBottom: false },
        ...(isAdmin ? [{ to: '/admin', label: 'Utility (Admin)', icon: ShieldCheck, showOnBottom: false }] : []),
      ]
    }
  ];

  // Flattened items for mobile bottom bar logic
  const bottomTabs = navGroups.flatMap(g => g.items).filter(i => i.showOnBottom).slice(0, 5); // Limit to 5 for space

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900 flex font-sans">
      
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm transition-opacity"
          onClick={() => setSidebarOpen(false)}
        ></div>
      )}

      {/* Sidebar (Desktop & Mobile Drawer) */}
      <aside 
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-gradient-to-b from-slate-900 via-[#1e1b4b] to-slate-900 text-white transform transition-transform duration-300 ease-out 
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:static shadow-2xl lg:shadow-none border-r border-white/5 flex flex-col`}
      >
        {/* Brand Header */}
        <div className="h-24 flex items-center px-8 border-b border-white/5 bg-white/5">
          <div className="flex items-center gap-3">
             <div className="w-10 h-10 rounded-lg overflow-hidden shadow-lg shadow-indigo-500/30 flex-shrink-0">
                <img src="/Ministry-Manager/apple-touch-icon.png" alt="Ministry Manager" className="w-full h-full object-cover" />
             </div>
             <div>
                <h1 className="text-xl font-bold tracking-tight text-white leading-none">
                  MINISTRY <span className="text-indigo-400">MGR</span>
                </h1>
                <p className="text-[10px] text-slate-400 font-medium tracking-widest uppercase mt-1">
                  Pastoral Suite
                </p>
             </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden ml-auto p-2 text-slate-400 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>
        
        {/* Scrollable Navigation */}
        <nav className="flex-1 overflow-y-auto px-4 py-6 space-y-8 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
          {navGroups.map((group, idx) => (
            <div key={idx}>
              {group.title && (
                <h3 className="px-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                  {group.title}
                  <div className="h-px bg-slate-800 flex-1"></div>
                </h3>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = isActiveLink(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={`group relative flex items-center px-4 py-3 text-sm font-medium rounded-xl transition-all duration-200 
                        ${active 
                          ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-900/50 translate-x-1' 
                          : 'text-slate-400 hover:text-slate-100 hover:bg-white/5 hover:translate-x-1'
                        }`}
                    >
                      <item.icon className={`w-5 h-5 mr-3 transition-colors ${active ? 'text-white' : 'text-slate-500 group-hover:text-indigo-400'}`} />
                      <span className="flex-1">{item.label}</span>
                      {active && <ChevronRight className="w-4 h-4 opacity-50" />}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User / Footer Area */}
        <div className="p-4 border-t border-white/5 bg-black/20">
            <div className="flex items-center gap-3 px-2">
                <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-bold text-white ring-2 ring-indigo-400/30">
                    {initials}
                </div>
                <div className="overflow-hidden flex-1">
                    <p className="text-sm font-medium text-white truncate">{displayName || userEmail}</p>
                    <p className="text-xs text-slate-500 truncate">{userEmail}</p>
                </div>
                <button
                  onClick={handleSignOut}
                  title="Sign out"
                  className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-white/10 rounded-lg transition-all"
                >
                  <LogOut className="w-4 h-4" />
                </button>
            </div>
          <div className="mt-3 px-2">
            <button
              onClick={toggleDark}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/10 transition-all"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
          <div className="mt-2 px-2 text-center">
            <span className="text-[10px] text-slate-600 tracking-wider">
              v{(typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0')}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen relative bg-gray-50/50 dark:bg-slate-900">
        
        {/* Mobile Header */}
        <header className="lg:hidden h-16 bg-white/90 dark:bg-slate-800/90 backdrop-blur-md border-b border-gray-100 dark:border-slate-700 flex items-center px-4 justify-between z-40 sticky top-0 shadow-sm">
          <div className="flex items-center gap-2">
              <img src="/Ministry-Manager/apple-touch-icon.png" alt="Ministry Manager" className="w-7 h-7 rounded-md object-cover" />
              <span className="font-bold text-lg text-gray-800 dark:text-white">
                Ministry Mgr
              </span>
          </div>
          <div className="flex items-center gap-1">
              <Link to="/search" className="p-2 text-gray-500 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-full active:scale-95 transition-all" aria-label="Search">
                  <Search className="w-5 h-5" />
              </Link>
              <button onClick={toggleDark} className="p-2 text-gray-500 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-full active:scale-95 transition-all" aria-label="Toggle dark mode">
                  {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              <button onClick={() => setSidebarOpen(true)} className="p-2 -mr-2 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-full active:scale-95 transition-all">
                 <Menu className="w-6 h-6" />
              </button>
          </div>
        </header>

        {/* Main Body */}
        <main className={`flex-1 min-h-0 h-full overflow-x-hidden scroll-smooth ${isBookOfWorshipPage ? 'overflow-y-hidden p-0 pb-0' : 'overflow-y-auto p-4 sm:p-6 lg:p-10 pb-28 lg:pb-10'}`}>
          <div className={`${isBookOfWorshipPage ? 'w-full h-full min-h-0' : 'max-w-7xl mx-auto h-full'}`}>
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-800 border-t border-gray-200 dark:border-slate-700 z-40 pb-[env(safe-area-inset-bottom)] flex justify-around items-center h-[72px] shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
            {bottomTabs.map(item => {
               const active = isActiveLink(item.to);
               return (
                <Link 
                    key={item.to} 
                    to={item.to} 
                    className={`flex flex-col items-center justify-center w-full h-full space-y-1 active:scale-90 transition-transform relative ${active ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400 dark:text-slate-500'}`}
                >
                    {active && <div className="absolute top-0 w-12 h-1 bg-indigo-600 rounded-b-full"></div>}
                    <item.icon className={`w-6 h-6 ${active ? 'fill-indigo-50' : ''}`} />
                    <span className="text-[10px] font-medium leading-none">{item.mobileLabel || item.label}</span>
                </Link>
               );
            })}
            
            <button 
                onClick={() => setSidebarOpen(true)}
                className={`flex flex-col items-center justify-center w-full h-full space-y-1 active:scale-90 transition-transform ${sidebarOpen ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400 dark:text-slate-500'}`}
            >
                <Menu className="w-6 h-6" />
                <span className="text-[10px] font-medium leading-none">Menu</span>
            </button>
        </div>
      </div>
    </div>
  );
};

export default Layout;
