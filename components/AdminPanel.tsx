import React, { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { getAuthRedirectUrl } from '../utils/authRedirect';
import { ShieldCheck, UserCheck, UserX, Loader2, RefreshCw, Crown, Clock, MessageSquare, Bug, Sparkles, MessageCircle, CheckCheck, Circle, KeyRound, Mail, Eye, UserRound, CalendarDays, BadgeCheck, ChevronRight, ChevronDown } from 'lucide-react';
import Modal from './Modal';

interface UserProfile {
  id: string;
  email: string;
  approved: boolean;
  is_admin: boolean;
  created_at: string;
}

interface FeedbackItem {
  id: string;
  email: string;
  category: string;
  subject: string;
  description: string;
  status: string;
  created_at: string;
}

type Tab = 'users' | 'feedback';
type ConfirmActionType = 'approval' | 'reset_pin' | 'reset_password' | 'reject';

interface ConfirmAction {
  type: ConfirmActionType;
  user: UserProfile;
  nextApproved?: boolean;
}

interface UserDetailsView {
  displayName: string;
  user: UserProfile;
}

const categoryIcon = (cat: string) => {
  if (cat === 'Bug') return <Bug className="w-3.5 h-3.5 text-red-500" />;
  if (cat === 'Feature Request') return <Sparkles className="w-3.5 h-3.5 text-indigo-500" />;
  return <MessageCircle className="w-3.5 h-3.5 text-gray-500" />;
};

const categoryColor = (cat: string) => {
  if (cat === 'Bug') return 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800';
  if (cat === 'Feature Request') return 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
  return 'bg-gray-50 dark:bg-slate-700 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-600';
};

const AdminPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [updating, setUpdating] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [expandedFeedback, setExpandedFeedback] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [isApprovedOpen, setIsApprovedOpen] = useState(false);
  const [isPendingOpen, setIsPendingOpen] = useState(true);
  const [userActionMessage, setUserActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [userDetailsView, setUserDetailsView] = useState<UserDetailsView | null>(null);
  const redirectTo = getAuthRedirectUrl();

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setCurrentUserId(user.id);
        checkAdminAndLoad(user.id);
      }
    });
  }, []);

  const checkAdminAndLoad = async (userId: string) => {
    const { data } = await supabase
      .from('user_profiles')
      .select('is_admin')
      .eq('id', userId)
      .single();

    if (!data?.is_admin) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    setIsAdmin(true);
    await loadUsers();
  };

  const loadUsers = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, email, approved, is_admin, created_at')
      .order('created_at', { ascending: false });

    if (!error && data) setUsers(data);
    setLoading(false);
  };

  const loadFeedback = async () => {
    setFeedbackLoading(true);
    const { data, error } = await supabase
      .from('feedback')
      .select('id, email, category, subject, description, status, created_at')
      .order('created_at', { ascending: false });
    if (!error && data) setFeedback(data);
    setFeedbackLoading(false);
  };

  const updateFeedbackStatus = async (id: string, status: string) => {
    setUpdating(id);
    const { error } = await supabase.from('feedback').update({ status }).eq('id', id);
    if (!error) setFeedback(prev => prev.map(f => f.id === id ? { ...f, status } : f));
    setUpdating(null);
  };

  const handleTabChange = (tab: Tab) => {
    setActiveTab(tab);
    if (tab === 'feedback' && feedback.length === 0) loadFeedback();
  };

  const getDisplayName = (email: string) => {
    const emailPrefix = email?.split('@')[0] || '';
    return emailPrefix.replace(/[._-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  };

  const requestApprovalChange = (user: UserProfile) => {
    if (user.id === currentUserId) return;
    setConfirmAction({ type: 'approval', user, nextApproved: !user.approved });
  };

  const requestRejectUser = (user: UserProfile) => {
    if (user.id === currentUserId || user.approved) return;
    setConfirmAction({ type: 'reject', user });
  };

  const toggleApproval = async (user: UserProfile, nextApproved: boolean) => {
    setUpdating(user.id);
    const { error } = await supabase
      .from('user_profiles')
      .update({ approved: nextApproved })
      .eq('id', user.id);
    if (!error) {
      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, approved: nextApproved } : u));
      setUserActionMessage({
        type: 'success',
        text: `${nextApproved ? 'Approved' : 'Revoked approval for'} ${user.email}`,
      });
    } else {
      setUserActionMessage({
        type: 'error',
        text: `Failed to update ${user.email}: ${error.message}`,
      });
    }
    setUpdating(null);
  };

  const requestPinReset = (user: UserProfile) => {
    if (user.id === currentUserId) return;
    setConfirmAction({ type: 'reset_pin', user });
  };

  const resetUserPin = async (user: UserProfile) => {
    setUpdating(user.id + '_pin');
    const { error } = await supabase.from('user_profiles').update({ pin: null }).eq('id', user.id);
    setUpdating(null);
    if (error) {
      setUserActionMessage({ type: 'error', text: `Failed to reset PIN for ${user.email}: ${error.message}` });
      return;
    }

    setUserActionMessage({ type: 'success', text: `PIN reset for ${user.email}` });
  };

  const requestPasswordReset = (user: UserProfile) => {
    setConfirmAction({ type: 'reset_password', user });
  };

  const rejectPendingUser = async (user: UserProfile) => {
    setUpdating(user.id + '_reject');
    const { error } = await supabase.from('user_profiles').delete().eq('id', user.id);
    setUpdating(null);
    if (error) {
      setUserActionMessage({
        type: 'error',
        text: `Failed to reject ${user.email}: ${error.message}`,
      });
      return;
    }

    setUsers(prev => prev.filter(u => u.id !== user.id));
    setUpdating(null);
    setUserActionMessage({
      type: 'success',
      text: `Rejected ${user.email}`,
    });
  };

  const sendPasswordReset = async (user: UserProfile) => {
    setUpdating(user.id + '_pwd');
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo,
    });
    setUpdating(null);
    if (error) {
      setUserActionMessage({ type: 'error', text: `Failed to send reset email to ${user.email}: ${error.message}` });
    } else {
      setUserActionMessage({ type: 'success', text: `Password reset email sent to ${user.email}` });
    }
  };

  const getConfirmTitle = () => {
    if (!confirmAction) return '';
    if (confirmAction.type === 'approval') {
      return confirmAction.nextApproved ? 'Approve User' : 'Revoke Approval';
    }
    if (confirmAction.type === 'reject') return 'Reject User';
    if (confirmAction.type === 'reset_pin') return 'Reset PIN';
    return 'Send Password Reset';
  };

  const getConfirmMessage = () => {
    if (!confirmAction) return '';
    if (confirmAction.type === 'approval') {
      return `${confirmAction.nextApproved ? 'Approve this user for access?' : 'Revoke this user\'s access?'}\n\nEmail: ${confirmAction.user.email}`;
    }
    if (confirmAction.type === 'reject') {
      return `Reject this pending user?\n\nEmail: ${confirmAction.user.email}\n\nThis will remove them from the pending approval list.`;
    }
    if (confirmAction.type === 'reset_pin') {
      return `Reset PIN for this user?\n\nEmail: ${confirmAction.user.email}\n\nThey will create a new PIN on next login.`;
    }
    return `Send password reset email to this user?\n\nEmail: ${confirmAction.user.email}`;
  };

  const getConfirmButtonText = () => {
    if (!confirmAction) return 'Confirm';
    if (confirmAction.type === 'approval') return confirmAction.nextApproved ? 'Approve' : 'Revoke';
    if (confirmAction.type === 'reject') return 'Reject';
    if (confirmAction.type === 'reset_pin') return 'Reset PIN';
    return 'Send Email';
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;

    if (confirmAction.type === 'approval') {
      await toggleApproval(confirmAction.user, !!confirmAction.nextApproved);
      return;
    }

    if (confirmAction.type === 'reset_pin') {
      await resetUserPin(confirmAction.user);
      return;
    }

    if (confirmAction.type === 'reject') {
      await rejectPendingUser(confirmAction.user);
      return;
    }

    await sendPasswordReset(confirmAction.user);
  };

  const openUserDetails = (user: UserProfile) => {
    setUserDetailsView({
      user,
      displayName: getDisplayName(user.email),
    });
  };

  const pendingCount = users.filter(u => !u.approved).length;
  const approvedCount = users.filter(u => u.approved).length;
  const newFeedbackCount = feedback.filter(f => f.status === 'New').length;
  const normalizedSearch = userSearch.trim().toLowerCase();
  const filteredUsers = users.filter(user => {
    if (!normalizedSearch) return true;
    const displayName = getDisplayName(user.email).toLowerCase();
    return user.email.toLowerCase().includes(normalizedSearch) || displayName.includes(normalizedSearch);
  });
  const filteredApprovedUsers = filteredUsers.filter(user => user.approved);
  const filteredPendingUsers = filteredUsers.filter(user => !user.approved);

  const renderUserCard = (user: UserProfile) => {
    const isSelf = user.id === currentUserId;
    const displayName = getDisplayName(user.email);
    const initials = displayName.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
    const joinedDate = new Date(user.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

    return (
      <div key={user.id} className={`group relative p-4 bg-white dark:bg-slate-800/90 rounded-2xl border shadow-sm transition-all hover:shadow-md ${user.approved ? 'border-gray-100 dark:border-slate-700' : 'border-yellow-200 dark:border-yellow-800 bg-yellow-50/50 dark:bg-yellow-900/10'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-sm font-bold text-white flex-shrink-0 ${user.is_admin ? 'bg-indigo-600' : 'bg-slate-500'}`}>{initials}</div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">{displayName}</p>
              {user.is_admin && <span className="flex items-center gap-1 px-2 py-0.5 bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-medium rounded-full"><Crown className="w-3 h-3" /> Admin</span>}
              {isSelf && <span className="px-2 py-0.5 bg-gray-100 dark:bg-slate-700 text-gray-500 dark:text-slate-400 text-xs rounded-full">You</span>}
            </div>
            <p className="text-sm text-gray-700 dark:text-slate-200 break-all mt-0.5">Email: {user.email}</p>
            <p className="text-xs text-gray-400 dark:text-slate-500 mt-0.5">Joined {joinedDate}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 flex-wrap sm:justify-end">
            <button
              onClick={() => openUserDetails(user)}
              disabled={!!updating}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 transition-all disabled:opacity-50"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${user.approved ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300' : 'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300'}`}>
              {user.approved ? 'Approved' : 'Pending'}
            </span>
            {!isSelf && (<>
              <button onClick={() => requestApprovalChange(user)} disabled={!!updating} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:opacity-50 ${user.approved ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 border border-red-200 dark:border-red-800' : 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 hover:bg-green-100 border border-green-200 dark:border-green-800'}`}>
                {updating === user.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : user.approved ? <><UserX className="w-3.5 h-3.5" /> Revoke</> : <><UserCheck className="w-3.5 h-3.5" /> Approve</>}
              </button>
              {!user.approved && (
                <button onClick={() => requestRejectUser(user)} disabled={!!updating} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 border border-red-200 dark:border-red-800 transition-all disabled:opacity-50">
                  {updating === user.id + '_reject' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><UserX className="w-3.5 h-3.5" /> Reject</>}
                </button>
              )}
              <button onClick={() => requestPinReset(user)} disabled={!!updating} title="Clear their PIN — they'll set a new one on next login" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 hover:bg-amber-100 border border-amber-200 dark:border-amber-800 transition-all disabled:opacity-50">
                {updating === user.id + '_pin' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><KeyRound className="w-3.5 h-3.5" /> Reset PIN</>}
              </button>
              <button onClick={() => requestPasswordReset(user)} disabled={!!updating} title="Send password reset email" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-800 transition-all disabled:opacity-50">
                {updating === user.id + '_pwd' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Mail className="w-3.5 h-3.5" /> Reset Password</>}
              </button>
            </>)}
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (isAdmin === false) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-center text-gray-500">
          <ShieldCheck className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="font-medium">Admin access required</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm border border-gray-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-indigo-500" />
            Admin Utility
          </h1>
          <p className="text-gray-500 dark:text-slate-400 text-sm mt-1">Manage users and review feedback</p>
        </div>
        <button
          onClick={() => activeTab === 'users' ? loadUsers() : loadFeedback()}
          className="flex items-center gap-2 px-4 py-2 text-sm bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-600 dark:text-slate-300 transition-all"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 dark:bg-slate-800 rounded-xl mb-6">
        <button
          onClick={() => handleTabChange('users')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
            activeTab === 'users'
              ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          Users
          {pendingCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-yellow-500 text-white text-xs rounded-full">{pendingCount}</span>
          )}
        </button>
        <button
          onClick={() => handleTabChange('feedback')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
            activeTab === 'feedback'
              ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Feedback
          {newFeedbackCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-indigo-500 text-white text-xs rounded-full">{newFeedbackCount}</span>
          )}
        </button>
      </div>

      {/* ── USERS TAB ── */}
      {activeTab === 'users' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700 bg-gradient-to-br from-white to-slate-50 dark:from-slate-800 dark:to-slate-900 shadow-sm">
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{users.length}</p>
              <p className="text-xs tracking-wide uppercase text-gray-500 dark:text-slate-400 mt-1">Total Users</p>
            </div>
            <div className="rounded-2xl p-4 border border-emerald-200/70 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/30 dark:to-slate-900 shadow-sm">
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-300">{approvedCount}</p>
              <p className="text-xs tracking-wide uppercase text-emerald-700/80 dark:text-emerald-400 mt-1">Approved</p>
            </div>
            <div className="rounded-2xl p-4 border border-amber-200/70 dark:border-amber-900/40 bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/30 dark:to-slate-900 shadow-sm">
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-300">{pendingCount}</p>
              <p className="text-xs tracking-wide uppercase text-amber-700/80 dark:text-amber-400 mt-1">Pending</p>
            </div>
          </div>

          {pendingCount > 0 && (
            <div className="mb-4 px-4 py-2 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg text-sm text-yellow-800 dark:text-yellow-300 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              {pendingCount} user{pendingCount > 1 ? 's are' : ' is'} waiting for approval
            </div>
          )}

          {userActionMessage && (
            <div className={`mb-4 px-4 py-2 rounded-lg text-sm border ${userActionMessage.type === 'success' ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300' : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'}`}>
              {userActionMessage.text}
            </div>
          )}

          <div className="mb-4 bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700 p-3 shadow-sm">
            <label htmlFor="userSearch" className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-2">
              Find user by email or name
            </label>
            <input
              id="userSearch"
              type="text"
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              placeholder="Type email (example@domain.com)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">Showing {filteredUsers.length} of {users.length} users</p>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50/70 to-white dark:from-emerald-950/30 dark:to-slate-900 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setIsApprovedOpen(prev => !prev)}
                className="w-full px-4 py-3 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  {isApprovedOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  <span className="font-semibold text-sm">Approved</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  {filteredApprovedUsers.length}
                </span>
              </button>
              {isApprovedOpen && (
                <div className="px-3 pb-3 space-y-3">
                  {filteredApprovedUsers.length > 0
                    ? filteredApprovedUsers.map(renderUserCard)
                    : <div className="text-center py-6 text-sm text-gray-400 dark:text-slate-500">No approved users in this view</div>}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-amber-200/70 dark:border-amber-900/40 bg-gradient-to-br from-amber-50/70 to-white dark:from-amber-950/30 dark:to-slate-900 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setIsPendingOpen(prev => !prev)}
                className="w-full px-4 py-3 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  {isPendingOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  <span className="font-semibold text-sm">Pending Approval</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                  {filteredPendingUsers.length}
                </span>
              </button>
              {isPendingOpen && (
                <div className="px-3 pb-3 space-y-3">
                  {filteredPendingUsers.length > 0
                    ? filteredPendingUsers.map(renderUserCard)
                    : <div className="text-center py-6 text-sm text-gray-400 dark:text-slate-500">No pending users in this view</div>}
                </div>
              )}
            </div>

            {users.length === 0 && <div className="text-center py-12 text-gray-400 dark:text-slate-500">No users found</div>}
            {users.length > 0 && filteredUsers.length === 0 && <div className="text-center py-12 text-gray-400 dark:text-slate-500">No user matches this email or name</div>}
          </div>
        </>
      )}

      {/* ── FEEDBACK TAB ── */}
      {activeTab === 'feedback' && (
        <>
          {feedbackLoading ? (
            <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-indigo-500" /></div>
          ) : feedback.length === 0 ? (
            <div className="text-center py-16 text-gray-400 dark:text-slate-500">
              <MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>No feedback submitted yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {feedback.map(item => (
                <div key={item.id} className="bg-white dark:bg-slate-800 rounded-xl border border-gray-100 dark:border-slate-700 overflow-hidden">
                  <div
                    className="flex items-center gap-3 p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700/50 transition-all"
                    onClick={() => setExpandedFeedback(expandedFeedback === item.id ? null : item.id)}
                  >
                    <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${categoryColor(item.category)}`}>
                      {categoryIcon(item.category)} {item.category}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{item.subject}</p>
                      <p className="text-xs text-gray-500 dark:text-slate-400">{item.email} · {new Date(item.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold flex-shrink-0 ${
                      item.status === 'Resolved' ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300' :
                      item.status === 'In Progress' ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300' :
                      'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300'
                    }`}>{item.status}</span>
                  </div>
                  {expandedFeedback === item.id && (
                    <div className="px-4 pb-4 border-t border-gray-100 dark:border-slate-700 pt-3">
                      <p className="text-sm text-gray-700 dark:text-slate-300 whitespace-pre-wrap mb-4">{item.description}</p>
                      <div className="flex gap-2">
                        {['New', 'In Progress', 'Resolved'].map(s => (
                          <button
                            key={s}
                            onClick={() => updateFeedbackStatus(item.id, s)}
                            disabled={updating === item.id || item.status === s}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all disabled:opacity-40 ${
                              item.status === s
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-slate-700 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-600 hover:border-indigo-400'
                            }`}
                          >
                            {updating === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : s === 'Resolved' ? <CheckCheck className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <Modal
        isOpen={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
        title={getConfirmTitle()}
        message={getConfirmMessage()}
        type="confirm"
        confirmText={getConfirmButtonText()}
        cancelText="Cancel"
      />

      <Modal
        isOpen={!!userDetailsView}
        onClose={() => setUserDetailsView(null)}
        title="Member Details"
        message=""
        type="info"
        confirmText="Close"
        maxWidthClass="max-w-xl"
      >
        {userDetailsView && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/80 dark:bg-slate-800/60">
              <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">Member</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2"><UserRound className="w-4 h-4 text-indigo-500" /> {userDetailsView.displayName}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/80 dark:bg-slate-800/60">
              <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">Email Address</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white break-all">{userDetailsView.user.email}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/80 dark:bg-slate-800/60">
                <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">Status</p>
                <p className={`text-sm font-semibold flex items-center gap-1.5 ${userDetailsView.user.approved ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'}`}><BadgeCheck className="w-4 h-4" /> {userDetailsView.user.approved ? 'Approved' : 'Pending Approval'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/80 dark:bg-slate-800/60">
                <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">Joined</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"><CalendarDays className="w-4 h-4 text-indigo-500" /> {new Date(userDetailsView.user.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AdminPanel;
