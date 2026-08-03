import React, { useState } from 'react';
import { ShieldCheck, AlertCircle } from 'lucide-react';
import { supabase } from '../supabaseClient';

interface SetPINProps {
  userId: string;
  onPinSet: (pin: string) => void;
}

const SetPIN: React.FC<SetPINProps> = ({ userId, onPinSet }) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [shake, setShake] = useState(false);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const handlePress = (num: string) => {
    setError('');
    if (step === 'enter' && pin.length < 6) {
      setPin(prev => prev + num);
    } else if (step === 'confirm' && confirmPin.length < 6) {
      setConfirmPin(prev => prev + num);
    }
  };

  const handleBackspace = () => {
    setError('');
    if (step === 'enter') setPin(prev => prev.slice(0, -1));
    else setConfirmPin(prev => prev.slice(0, -1));
  };

  const handleClear = () => {
    setError('');
    if (step === 'enter') setPin('');
    else setConfirmPin('');
  };

  // Auto-advance after entering 4+ digits
  React.useEffect(() => {
    if (step === 'enter' && pin.length >= 4) {
      const timer = setTimeout(() => setStep('confirm'), 300);
      return () => clearTimeout(timer);
    }
  }, [pin, step]);

  // Auto-submit confirmation
  React.useEffect(() => {
    if (step === 'confirm' && confirmPin.length === pin.length && confirmPin.length >= 4) {
      const timer = setTimeout(async () => {
        if (confirmPin !== pin) {
          setError('PINs do not match. Try again.');
          triggerShake();
          setConfirmPin('');
          setPin('');
          setStep('enter');
          return;
        }
        setSaving(true);
        const { error: dbError } = await supabase
          .from('user_profiles')
          .update({ pin })
          .eq('id', userId);
        setSaving(false);
        if (dbError) {
          setError('Failed to save PIN. Please try again.');
          return;
        }
        onPinSet(pin);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [confirmPin, pin, step, userId, onPinSet]);

  const currentValue = step === 'enter' ? pin : confirmPin;

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-20 left-10 w-72 h-72 bg-purple-300 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob"></div>
      <div className="absolute top-40 right-10 w-72 h-72 bg-indigo-300 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob animation-delay-2000"></div>

      <div className="w-full max-w-sm bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-white p-8 relative z-10">
        <div className="flex flex-col items-center mb-8">
          <div className="w-20 h-20 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-2xl flex items-center justify-center mb-4 shadow-xl">
            <ShieldCheck className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
            {step === 'enter' ? 'Create Your PIN' : 'Confirm Your PIN'}
          </h1>
          <p className="text-slate-500 text-sm mt-2 text-center">
            {step === 'enter'
              ? 'Choose a 4–6 digit PIN to lock your app'
              : 'Enter the same PIN again to confirm'}
          </p>
        </div>

        {/* Step indicator */}
        <div className="flex gap-2 justify-center mb-6">
          <div className={`h-1.5 w-12 rounded-full transition-all ${step === 'enter' ? 'bg-indigo-600' : 'bg-indigo-200'}`} />
          <div className={`h-1.5 w-12 rounded-full transition-all ${step === 'confirm' ? 'bg-indigo-600' : 'bg-indigo-200'}`} />
        </div>

        {/* PIN dots */}
        <div className="mb-8 h-12 flex items-center justify-center">
          {error ? (
            <div className={`text-red-500 font-semibold flex items-center gap-2 ${shake ? 'animate-shake' : ''}`}>
              <AlertCircle className="w-5 h-5" /> {error}
            </div>
          ) : (
            <div className={`flex gap-4 ${shake ? 'animate-shake' : ''}`}>
              {[...Array(Math.max(4, currentValue.length))].map((_, i) => (
                <div
                  key={i}
                  className={`w-4 h-4 rounded-full transition-all duration-300 ${
                    i < currentValue.length
                      ? 'bg-gradient-to-br from-indigo-600 to-purple-600 scale-125 shadow-lg'
                      : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          {[1,2,3,4,5,6,7,8,9].map(num => (
            <button
              key={num}
              onClick={() => handlePress(num.toString())}
              disabled={saving}
              className="h-16 rounded-2xl bg-white text-2xl font-bold text-slate-700 hover:bg-gradient-to-br hover:from-indigo-50 hover:to-purple-50 hover:scale-105 active:scale-95 transition-all shadow-md hover:shadow-lg border border-slate-100 disabled:opacity-50"
            >
              {num}
            </button>
          ))}
          <button onClick={handleClear} disabled={saving} className="h-16 rounded-2xl bg-white text-sm font-semibold text-slate-500 hover:bg-red-50 hover:text-red-500 transition-all shadow-md border border-slate-100 disabled:opacity-50">
            Clear
          </button>
          <button onClick={() => handlePress('0')} disabled={saving} className="h-16 rounded-2xl bg-white text-2xl font-bold text-slate-700 hover:bg-gradient-to-br hover:from-indigo-50 hover:to-purple-50 hover:scale-105 active:scale-95 transition-all shadow-md hover:shadow-lg border border-slate-100 disabled:opacity-50">
            0
          </button>
          <button onClick={handleBackspace} disabled={saving} className="h-16 rounded-2xl bg-white flex items-center justify-center text-slate-500 hover:bg-red-50 hover:text-red-500 transition-all shadow-md border border-slate-100 disabled:opacity-50">
            ⌫
          </button>
        </div>

        {saving && <p className="text-center text-sm text-indigo-500 font-medium mt-2">Saving your PIN...</p>}
      </div>
    </div>
  );
};

export default SetPIN;
