
import React, { useState, useEffect, Suspense, lazy } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import OfflineApp from './components/OfflineApp';
import { clearOfflineLibrary, refreshOfflineLibraryIfStale } from './services/offlineLibrary';
import { canReachServer, setAppStartedOffline } from './utils/connection';
import { Loader2 } from 'lucide-react';
import Layout from './components/Layout';
import PINLock from './components/PINLock';
import SetPIN from './components/SetPIN';
import Auth from './components/Auth';
import ReminderAlerts from './components/ReminderAlerts';
import { supabase } from './supabaseClient';
import { getPinLength } from './services/pinService';

// Lazy load route components for code splitting
const Home = lazy(() => import('./components/Home'));
const StandingOrders = lazy(() => import('./components/StandingOrders'));
const TaskManager = lazy(() => import('./components/TaskManager'));
const ReminderSystem = lazy(() => import('./components/ReminderSystem'));
const CounselingManager = lazy(() => import('./components/CounselingManager'));
const MembersVisitation = lazy(() => import('./components/MembersVisitation'));
const IdeasJournal = lazy(() => import('./components/IdeasJournal'));
const Settings = lazy(() => import('./components/Settings'));
const Devotion = lazy(() => import('./components/Devotion'));
const ChristianCalendar = lazy(() => import('./components/ChristianCalendar'));
const SermonBuilder = lazy(() => import('./components/SermonBuilder'));
const Hymnal = lazy(() => import('./components/Hymnal'));
const SongCanvas = lazy(() => import('./components/SongCanvas'));
const SermonNotes = lazy(() => import('./components/SermonNotes'));
const MeetingMinutes = lazy(() => import('./components/MeetingMinutes'));
const MinisterDiary = lazy(() => import('./components/MinisterDiary'));
const JohnWesley = lazy(() => import('./components/JohnWesley'));
const BookOfWorship = lazy(() => import('./components/BookOfWorship'));
const ServicePlanner = lazy(() => import('./components/ServicePlanner'));
const ProgramsCalendar = lazy(() => import('./components/ProgramsCalendar'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));
const Feedback = lazy(() => import('./components/Feedback'));
const GlobalSearch = lazy(() => import('./components/GlobalSearch'));
const BackupOffline = lazy(() => import('./components/BackupOffline'));

declare const __APP_VERSION__: string;

// Loading component
const LoadingFallback = () => (
  <div className="flex items-center justify-center min-h-screen bg-gray-50">
    <div className="flex flex-col items-center gap-3">
      <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
      <p className="text-sm text-gray-600 font-medium">Loading...</p>
    </div>
  </div>
);

const PendingApproval: React.FC<{ email: string; onSignOut: () => void }> = ({ email, onSignOut }) => (
  <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
    <div className="max-w-md w-full bg-white rounded-lg shadow-xl overflow-hidden">
      <div className="px-6 py-10 text-center">
        <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Loader2 className="w-8 h-8 text-yellow-500" />
        </div>
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Awaiting Approval</h2>
        <p className="text-gray-600 mb-1">
          Your account (<span className="font-medium">{email}</span>) has been created.
        </p>
        <p className="text-gray-600 mb-6">
          Please wait for the administrator to approve your access. You'll be able to log in once approved.
        </p>
        <button
          onClick={onSignOut}
          className="text-sm text-red-500 hover:text-red-700 font-medium focus:outline-none"
        >
          Sign out
        </button>
      </div>
    </div>
  </div>
);

const App: React.FC = () => {
  const [session, setSession] = useState<any>(undefined);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const [pinLength, setPinLength] = useState<number | null | undefined>(undefined); // undefined=loading, null=not set
  const [pinError, setPinError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    return sessionStorage.getItem('ministryAppUnlocked') === 'true';
  });
  const [startedOffline, setStartedOffline] = useState(false);

  useEffect(() => {
    canReachServer().then((reachable) => {
      if (reachable) return;
      setAppStartedOffline(true);
      setStartedOffline(true);
    });
  }, []);

  const isOpen = Boolean(session && isApproved && isUnlocked);

  useEffect(() => {
    if (!isOpen) return;
    setAppStartedOffline(false);
    setStartedOffline(false);
    void refreshOfflineLibraryIfStale();
  }, [isOpen]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === 'SIGNED_OUT') void clearOfflineLibrary();
      if (!session) {
        sessionStorage.removeItem('ministryAppUnlocked');
        setIsUnlocked(false);
        setIsApproved(null);
        setPinLength(undefined);
        setPinError(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Fetch approval status + PIN whenever someone signs in
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let current = true;
    setIsApproved(null);
    setPinLength(undefined);
    setPinError(false);
    const load = async () => {
      const { data } = await supabase
        .from('user_profiles').select('approved').eq('id', userId).single();
      if (!current) return;
      setIsApproved(data?.approved ?? false);
      if (!data?.approved) return;
      try {
        const length = await getPinLength();
        if (current) setPinLength(length);
      } catch {
        if (current) setPinError(true);
      }
    };
    load().catch(() => { if (current) setIsApproved(false); });
    return () => { current = false; };
  }, [userId, loadAttempt]);

  const handleUnlock = () => {
    sessionStorage.setItem('ministryAppUnlocked', 'true');
    setIsUnlocked(true);
  };

  const handlePinSet = (length: number) => {
    setPinLength(length);
  };

  const handlePinChanged = (length: number) => {
    setPinLength(length);
    // Reset unlock so user enters new PIN immediately
    sessionStorage.removeItem('ministryAppUnlocked');
    setIsUnlocked(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  // Started without internet, so the account can't be checked: show only what is saved on this device
  if (startedOffline && !isOpen) {
    return <OfflineApp />;
  }

  // Still checking auth state
  if (session === undefined || (session && (isApproved === null || (isApproved && pinLength === undefined && !pinError)))) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
          <p className="text-sm text-gray-600 font-medium">Loading...</p>
        </div>
      </div>
    );
  }

  // Not logged in → show sign-in / sign-up screen
  if (!session) {
    return <Auth />;
  }

  // Logged in but not yet approved by admin
  if (!isApproved) {
    return <PendingApproval email={session.user.email} onSignOut={handleSignOut} />;
  }

  if (pinError) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50 px-4">
        <div role="alert" className="text-center">
          <p className="text-gray-700 mb-4">Could not load your PIN settings. Check your connection.</p>
          <button onClick={() => setLoadAttempt(n => n + 1)} className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg font-medium">Try again</button>
        </div>
      </div>
    );
  }

  // Approved but no PIN set yet → let user create their PIN
  if (pinLength === null) {
    return <SetPIN onPinSet={handlePinSet} />;
  }

  // Approved but PIN not entered this session
  if (!isUnlocked) {
    return <PINLock onUnlock={handleUnlock} pinLength={pinLength} />;
  }

  return (
    <HashRouter>
      <ReminderAlerts />
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route path="/" element={<Layout><Home /></Layout>} />

          <Route path="/sermons" element={<Layout><SermonBuilder /></Layout>} />

          <Route path="/service-planner" element={<Layout><ServicePlanner /></Layout>} />

          <Route path="/programs" element={<Layout><ProgramsCalendar /></Layout>} />

          <Route path="/sermon-notes" element={<Layout><SermonNotes /></Layout>} />

          <Route path="/devotion" element={<Layout><Devotion /></Layout>} />

          <Route path="/hymnal" element={<Layout><Hymnal /></Layout>} />

          <Route path="/song-canvas" element={<Layout><SongCanvas /></Layout>} />

          <Route path="/christian-calendar" element={<Layout><ChristianCalendar /></Layout>} />

          <Route path="/standing-orders" element={<Layout><StandingOrders /></Layout>} />
          
          <Route path="/tasks" element={<Layout><TaskManager /></Layout>} />

          <Route path="/meetings" element={<Layout><MeetingMinutes /></Layout>} />

          <Route path="/reminders" element={<Layout><ReminderSystem /></Layout>} />
          
          <Route path="/counseling" element={<Layout><CounselingManager /></Layout>} />
          
          <Route path="/members" element={<Layout><MembersVisitation /></Layout>} />

          <Route path="/ideas" element={<Layout><IdeasJournal /></Layout>} />
          
          <Route path="/diary" element={<Layout><MinisterDiary /></Layout>} />

          <Route path="/john-wesley" element={<Layout><JohnWesley /></Layout>} />

          <Route path="/book-of-worship" element={<Layout><BookOfWorship /></Layout>} />
          
          <Route path="/settings" element={<Layout><Settings onPinChanged={handlePinChanged} /></Layout>} />
          
          <Route path="/admin" element={<Layout><AdminPanel /></Layout>} />
          
          <Route path="/feedback" element={<Layout><Feedback /></Layout>} />
          
          <Route path="/search" element={<Layout><GlobalSearch /></Layout>} />

          <Route path="/backup" element={<Layout><BackupOffline /></Layout>} />

          {/* Redirect unknown paths to home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
};

export default App;
