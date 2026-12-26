
import React, { useState, useEffect } from 'react';
import { Delete, AlertCircle, BookOpen } from 'lucide-react';
import { checkPin } from '../services/pinService';

interface PINLockProps {
  onUnlock: () => void;
  pinLength: number;
}

const PINLock: React.FC<PINLockProps> = ({ onUnlock, pinLength }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [success, setSuccess] = useState(false);
  const [checking, setChecking] = useState(false);

  const handlePress = (num: string) => {
    if (!checking && !success && pin.length < pinLength) {
      setPin(prev => prev + num);
      setError('');
    }
  };

  const handleClear = () => { setPin(''); setError(''); };
  const handleBackspace = () => { setPin(prev => prev.slice(0, -1)); setError(''); };

  const attemptUnlock = async (entered: string) => {
    if (checking || success) return;
    setChecking(true);
    const result = await checkPin(entered);
    setChecking(false);
    if (result.ok) {
      setSuccess(true);
      setTimeout(() => onUnlock(), 400);
    } else {
      setError(result.message);
      setShake(true);
      setTimeout(() => { setShake(false); setPin(''); }, 500);
    }
  };

  useEffect(() => {
    if (pin.length === pinLength) {
      const timer = setTimeout(() => attemptUnlock(pin), 200);
      return () => clearTimeout(timer);
    }
  }, [pin, pinLength]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden"
         style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #1e3a5f 100%)' }}>

      {/* Background glows */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full border border-white/5 pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] rounded-full border border-white/5 pointer-events-none" />

      {/* Card */}
      <div className="w-full max-w-sm relative z-10 rounded-3xl border border-white/10 backdrop-blur-xl overflow-hidden"
           style={{ background: 'rgba(255,255,255,0.06)', boxShadow: '0 25px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)' }}>

        {/* Top gradient bar */}
        <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-400" />

        <div className="p-8">
          {/* Header */}
          <div className="flex flex-col items-center mb-8">
            {/* Cross + Book logo */}
            <div className="relative mb-5">
              <div className="relative w-16 h-20">
                <div className="absolute inset-0 bg-amber-400/20 rounded-full blur-xl scale-150" />
                <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[10px] h-full rounded-full bg-gradient-to-b from-amber-300 to-amber-500 shadow-lg shadow-amber-500/40" />
                <div className="absolute top-6 left-0 w-full h-[10px] rounded-full bg-gradient-to-r from-amber-300 to-amber-500 shadow-lg shadow-amber-500/40" />
              </div>
              <div className="flex justify-center mt-1 gap-1">
                <BookOpen className="w-4 h-4 text-amber-400/60" />
              </div>
            </div>
            <h1 className="text-2xl font-black text-white tracking-widest uppercase"
                style={{ textShadow: '0 0 30px rgba(129,140,248,0.4)' }}>
              Ministry
            </h1>
            <p className="text-amber-400 text-[10px] font-bold tracking-[0.35em] uppercase mt-1">Enter Your PIN</p>
          </div>

          {/* PIN dots */}
          <div className="mb-8 h-10 flex items-center justify-center">
            <div className={`flex gap-3 ${shake ? 'animate-shake' : ''}`}>
              {error ? (
                <div className="flex items-center gap-2 text-red-400 font-semibold text-sm">
                  <AlertCircle className="w-4 h-4" /> {error}
                </div>
              ) : success ? (
                <div className="flex items-center gap-2 text-green-400 font-semibold text-sm">
                  ✓ Unlocked
                </div>
              ) : (
                [...Array(pinLength)].map((_, i) => (
                  <div key={i} className={`w-3.5 h-3.5 rounded-full transition-all duration-200 ${
                    i < pin.length
                      ? 'bg-gradient-to-br from-amber-300 to-amber-500 scale-125 shadow-lg shadow-amber-500/50'
                      : 'bg-white/15'
                  }`} />
                ))
              )}
            </div>
          </div>

          {/* Keypad */}
          <div className="grid grid-cols-3 gap-3 mb-3">
            {[1,2,3,4,5,6,7,8,9].map(num => (
              <button key={num} onClick={() => handlePress(num.toString())}
                className="h-14 rounded-2xl text-xl font-bold text-white transition-all active:scale-90"
                style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.1)' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(99,102,241,0.25)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.08)')}
              >
                {num}
              </button>
            ))}
            <button onClick={handleClear}
              className="h-14 rounded-2xl text-xs font-semibold text-slate-400 hover:text-amber-400 transition-all active:scale-90"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
              Clear
            </button>
            <button onClick={() => handlePress('0')}
              className="h-14 rounded-2xl text-xl font-bold text-white transition-all active:scale-90"
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.1)' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(99,102,241,0.25)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.08)')}
            >
              0
            </button>
            <button onClick={handleBackspace}
              className="h-14 rounded-2xl text-slate-400 hover:text-amber-400 transition-all active:scale-90 flex items-center justify-center"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <Delete className="w-5 h-5" />
            </button>
          </div>

          {/* Submit button */}
          <button onClick={() => attemptUnlock(pin)} disabled={pin.length === 0 || checking || success}
            className="w-full py-3.5 rounded-2xl font-bold text-sm text-white transition-all disabled:opacity-30 mt-1"
            style={{ background: 'linear-gradient(135deg, #4f46e5, #7c3aed)', boxShadow: '0 8px 24px rgba(79,70,229,0.35)' }}>
            {checking ? 'Checking…' : 'Unlock App'}
          </button>
        </div>
      </div>

      <p className="text-slate-700 text-xs mt-6 relative z-10">Ministry Manager · Secure Session</p>

      <style>{`
        @keyframes shake {
          0%,100% { transform: translateX(0); }
          25% { transform: translateX(-8px); }
          75% { transform: translateX(8px); }
        }
        .animate-shake { animation: shake 0.4s cubic-bezier(.36,.07,.19,.97) both; }
      `}</style>
    </div>
  );
};

export default PINLock;

