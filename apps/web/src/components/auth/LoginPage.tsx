import React, { useState } from 'react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { BackdropCurves } from '../ui/BackdropCurves';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showSuccess, showError } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { email?: string; password?: string } = {};

    if (!email.trim()) {
      errors.email = 'Please enter your work email address';
    }
    if (!password.trim()) {
      errors.password = 'Please enter your password';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const result = await login(email, password);
      if (result.success) {
        showSuccess('Authentication Successful', result.message);
      } else {
        setErrorMessage(result.message);
        showError('Authentication Failed', result.message);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred during login.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass = (hasError?: string) =>
    `w-full h-[52px] pl-12 text-slate-900 border outline-none focus:outline-none transition px-3 text-sm rounded-2xl placeholder:text-slate-400 ${
      hasError
        ? 'bg-rose-50/70 border-rose-300 focus:bg-white focus:border-rose-500 ring-2 ring-rose-500/10'
        : 'bg-[#eaf1fe] border-transparent hover:bg-[#e2ecfd] focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10'
    }`;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-gradient-to-br from-white via-slate-50 to-brand-50/60 font-sans">
      <BackdropCurves />

      <div className="relative min-h-screen max-w-7xl mx-auto grid lg:grid-cols-[1.1fr_1fr] items-center gap-10 px-4 sm:px-8 lg:px-12 py-10">
        {/* ======================================================== */}
        {/* LEFT SIDE: Brand, headline and pellet illustration       */}
        {/* ======================================================== */}
        <div className="hidden lg:flex relative flex-col justify-center self-stretch select-none">
          <div className="relative pt-6">
            <img
              src="/logo.png"
              alt="Jay Polymer & Machinery"
              className="h-14 xl:h-16 w-auto object-contain mix-blend-multiply"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />

            <h1 className="mt-12 text-4xl xl:text-[44px] xl:leading-[1.2] font-semibold text-slate-900 tracking-tight">
              Precision Formulations.
              <br />
              <span className="text-brand-700">Seamless Production Flow.</span>
            </h1>
            <div className="mt-6 h-1 w-20 rounded-full bg-brand-700" />

            <p className="mt-6 max-w-md text-sm xl:text-base text-slate-500 leading-relaxed">
              Manage raw material inventories, calculate dynamic grade recipes (BOM), track trial and main production
              batches, and coordinate customer dispatches with real-time audit control.
            </p>
          </div>

          <img src="/pellets-hero.png" alt="" aria-hidden="true" draggable={false} className="relative z-0 mt-10 w-full max-w-[620px] h-auto [filter:drop-shadow(0_2px_4px_rgb(15_23_42/0.08))]" />
        </div>

        {/* ======================================================== */}
        {/* RIGHT SIDE: Authentication Card                          */}
        {/* ======================================================== */}
        <div className="w-full flex justify-center lg:justify-end">
        <div className="w-full max-w-md bg-white rounded-[28px] border border-slate-100 shadow-[0_30px_70px_-24px_rgb(37_99_235/0.30)] p-7 sm:p-10">
          {/* Mobile-only logo */}
          <div className="lg:hidden mb-8 flex justify-center">
            <img
              src="/logo.png"
              alt="Jay Polymer & Machinery"
              className="h-12 w-auto object-contain mix-blend-multiply"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>

          <div className="mb-8 text-center">
            <h2 className="text-[28px] leading-9 font-bold text-slate-900 tracking-tight">
              Sign In
            </h2>
            <p className="text-sm text-slate-500 mt-2">
              Access your Jay Polymers ERP
            </p>
          </div>

          {errorMessage && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3 text-xs sm:text-sm font-medium animate-in slide-in-from-top-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">{errorMessage}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Work Email Address <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-[18px] h-[18px]" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder="e.g. admin@jaypolymers.com"
                  autoFocus
                  className={`${inputClass(fieldErrors.email)} pr-4`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1.5 text-xs text-rose-600 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Password <span className="text-rose-500">*</span>
                </label>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-[18px] h-[18px]" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="Enter your account password"
                  className={`${inputClass(fieldErrors.password)} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1.5 text-xs text-rose-600 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2.5 bg-gradient-to-b from-brand-600 to-brand-800 hover:brightness-110 active:brightness-95 disabled:opacity-60 text-white transition shadow-[0_12px_24px_-8px_rgb(37_99_235/0.65)] cursor-pointer mt-6 h-[52px] px-4 text-base font-semibold rounded-full"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </form>
        </div>
        </div>
      </div>
    </div>
  );
};
