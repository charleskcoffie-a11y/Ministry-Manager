import React, { useState } from 'react';
import { supabase } from '../supabaseClient';
import { getAuthRedirectUrl } from '../utils/authRedirect';
import { Mail, Lock, Loader2, Eye, EyeOff, ShieldCheck, BookOpen } from 'lucide-react';

type Mode = 'signin' | 'signup' | 'forgot';

const Auth: React.FC = () => {
  const [mode, setMode] = useState<Mode>('signin');
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const redirectTo = getAuthRedirectUrl();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectTo,
          },
        });
        if (error) throw error;
        setMessage({
          text: 'Account created! Check your email to confirm. After confirmation, you will see the waiting-for-approval page until an admin approves your access.',
          type: 'success',
        });
        setMode('signin');
      } else if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        if (error) throw error;
        setMessage({ text: 'Password reset email sent! Check your inbox.', type: 'success' });
        setMode('signin');
      }
    } catch (error: any) {
      setMessage({ text: error.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const titles = {
    signin: { heading: 'Welcome Back, Minister', sub: 'Sign in to continue your ministry' },
    signup: { heading: 'Create Your Account', sub: 'Join and begin your ministry journey' },
    forgot: { heading: 'Reset Your Password', sub: 'Enter your email to receive a reset link' },
  };

  return (
    <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #1e3a5f 100%)' }}>

      {/* ── Left decorative panel ── */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center overflow-hidden">
        {/* Animated blobs */}
        <div className="absolute top-20 left-16 w-80 h-80 bg-indigo-600/25 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-24 right-16 w-64 h-64 bg-purple-500/20 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-yellow-400/5 rounded-full blur-3xl" />

        {/* Decorative ring */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] rounded-full border border-white/5" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] h-[320px] rounded-full border border-white/5" />

        {/* Content */}
        <div className="relative z-10 flex flex-col items-center text-center px-16">
          {/* Cross */}
          <div className="relative w-28 h-36 mb-6">
            <div className="absolute inset-0 bg-yellow-400/15 rounded-full blur-2xl scale-150" />
            <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[14px] h-full rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-yellow-600 shadow-2xl shadow-yellow-500/50" />
            <div className="absolute top-10 left-0 w-full h-[14px] rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-600 shadow-2xl shadow-yellow-500/50" />
          </div>

          <div className="mb-2 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-yellow-400/70" />
            <BookOpen className="w-5 h-5 text-yellow-400/70 scale-x-[-1]" />
          </div>

          <h1 className="text-5xl font-black text-white tracking-widest uppercase mb-3"
              style={{ textShadow: '0 0 40px rgba(129,140,248,0.5)' }}>
            Ministry
          </h1>
          <p className="text-amber-400 text-xs font-bold tracking-[0.4em] uppercase mb-8">
            Lead · Serve · Inspire
          </p>

          {/* Feature pills */}
          <div className="flex flex-col gap-2 w-full max-w-[260px]">
            {['Sermon Builder & Notes', 'Minister\'s Diary', 'Hymnal & Songs', 'Counseling Records', 'Tasks & Reminders'].map(f => (
              <div key={f} className="flex items-center gap-3 px-4 py-2 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                <span className="text-slate-300 text-xs">{f}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom quote */}
        <div className="absolute bottom-8 left-0 right-0 px-12 text-center">
          <p className="text-slate-600 text-xs italic">"I can do all things through Christ who strengthens me." — Phil 4:13</p>
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div className="w-full lg:w-1/2 flex items-center justify-center px-6 py-12 relative">
        {/* Subtle right-side glow */}
        <div className="absolute top-1/4 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 left-0 w-48 h-48 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-md relative z-10">
          {/* Mobile logo */}
          <div className="lg:hidden flex flex-col items-center mb-8">
            <div className="relative w-14 h-18 mb-3">
              <div className="absolute left-1/2 -translate-x-1/2 top-0 w-3 h-full rounded-full bg-gradient-to-b from-yellow-300 to-amber-500" />
              <div className="absolute top-5 left-0 w-full h-3 rounded-full bg-gradient-to-r from-yellow-300 to-amber-500" />
            </div>
            <h1 className="text-3xl font-black text-white tracking-widest uppercase">Ministry</h1>
            <p className="text-amber-400 text-[10px] font-bold tracking-[0.35em] uppercase mt-1">Called to Serve</p>
          </div>

          {/* Glass card */}
          <div className="rounded-3xl border border-white/10 backdrop-blur-xl overflow-hidden"
               style={{ background: 'rgba(255,255,255,0.06)', boxShadow: '0 25px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)' }}>

            {/* Card top gradient bar */}
            <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-400" />

            <div className="px-8 py-10">
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-white">{titles[mode].heading}</h2>
                <p className="text-slate-400 text-sm mt-1">{titles[mode].sub}</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Email */}
                <div className="relative">
                  <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                    <Mail className="w-4 h-4 text-slate-400" />
                  </div>
                  <input
                    type="email"
                    required
                    placeholder="Email address"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full pl-11 pr-4 py-3.5 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)' }}
                  />
                </div>

                {/* Password */}
                {mode !== 'forgot' && (
                  <div className="relative">
                    <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                      <Lock className="w-4 h-4 text-slate-400" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className="w-full pl-11 pr-11 py-3.5 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)' }}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-4 flex items-center text-slate-500 hover:text-slate-300 transition-colors">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                )}

                {/* Forgot password */}
                {mode === 'signin' && (
                  <div className="text-right">
                    <button type="button" onClick={() => { setMode('forgot'); setMessage(null); }}
                      className="text-xs text-amber-400 hover:text-amber-300 font-medium transition-colors">
                      Forgot Password?
                    </button>
                  </div>
                )}

                {/* Message */}
                {message && (
                  <div className={`text-sm px-4 py-3 rounded-xl border ${
                    message.type === 'success'
                      ? 'bg-green-500/10 text-green-300 border-green-500/30'
                      : 'bg-red-500/10 text-red-300 border-red-500/30'
                  }`}>
                    {message.text}
                  </div>
                )}

                {/* Submit */}
                <button type="submit" disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3.5 font-bold rounded-xl text-sm transition-all disabled:opacity-60 mt-2"
                  style={{ background: 'linear-gradient(135deg, #4f46e5, #7c3aed)', boxShadow: '0 8px 24px rgba(79,70,229,0.4)' }}>
                  {loading
                    ? <Loader2 className="animate-spin w-4 h-4 text-white" />
                    : <ShieldCheck className="w-4 h-4 text-white" />}
                  <span className="text-white">
                    {loading ? 'Please wait...' : mode === 'signin' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Send Reset Link'}
                  </span>
                </button>
              </form>

              {/* Toggle mode */}
              <div className="mt-6 text-center space-y-2">
                {mode !== 'signup' && (
                  <p className="text-sm text-slate-500">
                    Don't have an account?{' '}
                    <button onClick={() => { setMode('signup'); setMessage(null); }}
                      className="text-indigo-400 font-semibold hover:text-indigo-300 transition-colors">
                      Sign up
                    </button>
                  </p>
                )}
                {mode !== 'signin' && (
                  <p className="text-sm text-slate-500">
                    Already have an account?{' '}
                    <button onClick={() => { setMode('signin'); setMessage(null); }}
                      className="text-indigo-400 font-semibold hover:text-indigo-300 transition-colors">
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            </div>
          </div>

          <p className="text-center text-xs text-slate-700 mt-6">Ministry Manager · Pastoral Suite</p>
        </div>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.05); }
        }
        .animate-pulse { animation: pulse 4s ease-in-out infinite; }
      `}</style>
    </div>
  );
};

export default Auth;
