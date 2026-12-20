import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Mail, Phone, User, Building2, ArrowLeft, KeyRound, Shield, EyeOff, Eye, AlertCircle } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import BrandLogos from '../../Components/common/BrandLogos';
import { useBranding } from '../../hooks/useBranding';
import { useAuth, homeForRole } from '../../contexts/AuthContext';

// Set default axios configuration
axios.defaults.withCredentials = true;
axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';

interface AdminContact {
  name: string;
  email: string;
  phone: string;
  profile_pic?: string | null;
}

const DEFAULT_SCHOOL_CONTACT: AdminContact = {
  name: 'Sekolah Kebangsaan Pulau Serai',
  phone: '09-426 6437',
  email: 'CBA5089@moe.edu.my',
};

export default function Login() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  // The login screen is school-branded: show the school's crest, not the
  // I-HADIR system logo. ?school= carries the slug when arriving from a school
  // landing page; otherwise the API resolves the single hosted school.
  const [searchParams] = useSearchParams();
  const schoolSlug = searchParams.get('school') ?? undefined;
  const { schoolLogo, schoolName } = useBranding(schoolSlug);
  const [showPassword, setShowPassword] = useState(false);
  const [view, setView] = useState<'login' | 'forgot-password'>('login');

  // --- LOGIN STATE ---
  const [data, setData] = useState({ ic_number: '', password: '' });
  const [errors, setErrors] = useState<any>({});
  const [processing, setProcessing] = useState(false);

  // --- ADMIN CONTACTS STATE (for Forgot Password view) ---
  const [adminContacts, setAdminContacts] = useState<AdminContact[]>([]);
  const [contactsLoaded, setContactsLoaded] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [failedAvatars, setFailedAvatars] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (view !== 'forgot-password' || contactsLoaded) return;

    const fetchAdminContacts = async () => {
      setLoadingContacts(true);
      try {
        const res = await axios.get('/api/public/admin-contacts', {
          params: schoolSlug ? { school: schoolSlug } : {},
        });
        if (res.data?.success && Array.isArray(res.data.data)) {
          setAdminContacts(res.data.data.slice(0, 2));
        } else {
          setAdminContacts([]);
        }
      } catch (err) {
        console.error('Failed to fetch admin contacts:', err);
        setAdminContacts([]);
      } finally {
        setContactsLoaded(true);
        setLoadingContacts(false);
      }
    };

    fetchAdminContacts();
  }, [view, contactsLoaded, schoolSlug]);

  // --- LOGIN HANDLER ---
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    setErrors({});

    try {
      await axios.get('/sanctum/csrf-cookie');
      await axios.post('/login', data);
      // Load the freshly authenticated user so the dashboard knows the role
      // before we navigate (avoids a redirect bounce / wrong-menu flash).
      const me = await refresh();
      navigate(homeForRole(me?.role ?? null));
    } catch (error: any) {
      if (error.response && error.response.status === 422) {
        setErrors(error.response.data.errors);
      } else if (error.response && error.response.status === 419) {
        setErrors({ general: 'Session expired. Please refresh the page.' });
      } else {
        setErrors({ general: error.response?.data?.message || 'Invalid credentials or server error.' });
      }
    } finally {
      setProcessing(false);
    }
  };

  if (view === 'forgot-password') {
    const hasAdmins = adminContacts.length > 0;
    const contactsToDisplay = hasAdmins ? adminContacts : [DEFAULT_SCHOOL_CONTACT];

    return (
      <div className="min-h-screen w-full flex bg-[#fcfafa]">
        {/* Left Side - Admin Contact List */}
        <div className="w-full lg:w-1/2 flex flex-col p-8 lg:p-12 xl:p-16 relative">
          {/* Logo - Clickable to go back */}
          <div className="flex items-center gap-2 cursor-pointer mb-8" onClick={() => setView('login')}>
            <div className="flex-shrink-0 flex items-center">
              <BrandLogos src={schoolLogo} fallback="school" size="h-24" alt={schoolName ?? 'School Logo'} />
            </div>
          </div>

          {/* Content Container */}
          <div className="flex-1 flex flex-col justify-center max-w-md mx-auto w-full">
            {/* Header with Icon */}
            <div className="mb-8 text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-[#2f4fa8] to-[#436dc8] mb-6 shadow-lg">
                <KeyRound className="text-white" size={36} />
              </div>
              <h2 className="text-3xl font-bold text-[#2f4fa8] mb-3">Forgot Your Password?</h2>
              <p className="text-gray-500 text-sm leading-relaxed">
                Please contact the school {hasAdmins ? 'administrator' : 'office'} below to request a password reset for your account.
              </p>
            </div>

            {/* Contact Cards */}
            <div className="space-y-4 mb-8">
              {loadingContacts ? (
                <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-400 animate-pulse">
                  Loading contact information...
                </div>
              ) : (
                contactsToDisplay.map((contact, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:border-[#2f4fa8]/40 transition-all space-y-3"
                  >
                    <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
                      <div className="w-10 h-10 rounded-lg bg-[#2f4fa8]/10 text-[#2f4fa8] flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {hasAdmins && contact.profile_pic && !failedAvatars[idx] ? (
                          <img
                            src={contact.profile_pic}
                            alt={contact.name}
                            onError={() =>
                              setFailedAvatars((prev) => ({ ...prev, [idx]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : hasAdmins ? (
                          <User size={20} />
                        ) : (
                          <Building2 size={20} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#c53336] uppercase tracking-wider">
                          {hasAdmins ? `Administrator ${contactsToDisplay.length > 1 ? idx + 1 : ''}`.trim() : 'School Office'}
                        </p>
                        <h3 className="text-base font-bold text-[#2f4fa8] truncate">{contact.name}</h3>
                      </div>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-3 text-gray-600">
                        <Phone size={16} className="text-[#2f4fa8] flex-shrink-0" />
                        <span className="font-medium text-gray-400 text-xs uppercase w-14 flex-shrink-0">Telefon</span>
                        {contact.phone && contact.phone !== '-' ? (
                          <a href={`tel:${contact.phone.replace(/\s+/g, '')}`} className="font-semibold text-gray-800 hover:text-[#2f4fa8] hover:underline">
                            {contact.phone}
                          </a>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-gray-600">
                        <Mail size={16} className="text-[#2f4fa8] flex-shrink-0" />
                        <span className="font-medium text-gray-400 text-xs uppercase w-14 flex-shrink-0">Email</span>
                        {contact.email && contact.email !== '-' ? (
                          <a href={`mailto:${contact.email}`} className="font-semibold text-gray-800 hover:text-[#2f4fa8] hover:underline truncate">
                            {contact.email}
                          </a>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Back to Login Button */}
            <button
              type="button"
              onClick={() => setView('login')}
              className="w-full bg-[#2f4fa8] hover:bg-[#264190] text-white px-4 py-3 rounded-lg font-bold shadow-lg shadow-[#2f4fa8]/20 transition-all transform active:scale-[0.98] flex items-center justify-center gap-2"
            >
              <ArrowLeft size={18} />
              Back to Login
            </button>
          </div>

          {/* Footer */}
          <div className="mt-auto pt-8 flex justify-between items-center text-xs text-gray-400">
            <p>Copyright © 2026 I-HADIR System.</p>
            <a href="#" className="hover:text-[#2f4fa8] transition-colors">Privacy Policy</a>
          </div>
        </div>

        {/* Right Side - Visual/Branding */}
        <div className="hidden lg:flex w-1/2 bg-gradient-to-br from-[#2f4fa8] via-[#2f4fa8] to-[#436dc8] p-12 xl:p-16 flex-col justify-center relative overflow-hidden">
          {/* Background Patterns */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-[#c53336] rounded-full blur-[120px] opacity-20"></div>
          <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#8399cc] rounded-full blur-[120px] opacity-30"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] border border-white/10 rounded-full"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white/5 rounded-full"></div>

          {/* Content */}
          <div className="relative z-10 text-center mb-12">
            <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-white/10 backdrop-blur-sm mb-8 border border-white/20">
              <Shield className="text-white" size={48} />
            </div>
            <h2 className="text-4xl xl:text-5xl font-bold text-white mb-6 leading-tight">
              Account Access<br />Assistance
            </h2>
            <p className="text-blue-100/80 max-w-md mx-auto text-lg leading-relaxed">
              For security reasons, password resets are handled directly by your school administrator.
            </p>
          </div>

          {/* Feature Cards */}
          <div className="relative z-10 grid grid-cols-1 gap-4 max-w-lg mx-auto">
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 border border-white/20 hover:bg-white/15 transition-all">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-lg bg-[#c53336] flex items-center justify-center flex-shrink-0">
                  <Shield className="text-white" size={24} />
                </div>
                <div className="text-left">
                  <h3 className="text-white font-bold mb-1">Verified Reset Process</h3>
                  <p className="text-blue-100/70 text-sm">Administrators verify your identity before issuing a new password</p>
                </div>
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 border border-white/20 hover:bg-white/15 transition-all">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-lg bg-[#c53336] flex items-center justify-center flex-shrink-0">
                  <Phone className="text-white" size={24} />
                </div>
                <div className="text-left">
                  <h3 className="text-white font-bold mb-1">Direct Support</h3>
                  <p className="text-blue-100/70 text-sm">Reach out by phone or email for quick assistance</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex bg-[#fcfafa]">
      {/* Left Side - Form */}
      <div className="w-full lg:w-1/2 flex flex-col p-8 lg:p-12 xl:p-16 relative">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 cursor-pointer">
          <div className="flex-shrink-0 flex items-center">
            <BrandLogos src={schoolLogo} fallback="school" size="h-24" alt={schoolName ?? 'School Logo'} />
          </div>
        </Link>

        {/* Back Button (Mobile only mostly) */}
        <Link
          to="/"
          className="lg:hidden absolute top-8 right-8 text-[#2f4fa8] hover:text-[#c53336]"
        >
          <ArrowLeft />
        </Link>

        {/* Form Container */}
        <div className="flex-1 flex flex-col justify-center max-w-md mx-auto w-full">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-bold text-[#2f4fa8] mb-3">Welcome Back</h2>
            <p className="text-gray-500 text-sm">
              Enter your identification number and password to access your account.
            </p>
          </div>

          <form className="space-y-6" onSubmit={submit}>
            {errors.general && (
              <div className="bg-red-50 text-red-500 text-sm p-3 rounded-lg border border-red-100 flex items-center gap-2">
                <AlertCircle size={16} />
                {errors.general}
              </div>
            )}
            <div>
              <label className="block text-sm font-semibold text-[#2f4fa8] mb-2">
                Admin Identification Number
              </label>
              <input
                type="text"
                value={data.ic_number}
                onChange={(e) => setData({ ...data, ic_number: e.target.value })}
                placeholder="Enter your admin identification number"
                className={`w-full px-4 py-3 rounded-lg bg-gray-50 border ${errors.ic_number ? 'border-red-500' : 'border-gray-200'} focus:border-[#2f4fa8] focus:ring-2 focus:ring-[#2f4fa8]/10 outline-none transition-all text-[#2f4fa8]`}
              />
              {errors.ic_number && <p className="text-red-500 text-xs mt-1">{errors.ic_number}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#2f4fa8] mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={data.password}
                  onChange={(e) => setData({ ...data, password: e.target.value })}
                  placeholder="••••••••"
                  className={`w-full px-4 py-3 rounded-lg bg-gray-50 border ${errors.password ? 'border-red-500' : 'border-gray-200'} focus:border-[#2f4fa8] focus:ring-2 focus:ring-[#2f4fa8]/10 outline-none transition-all text-[#2f4fa8]`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-[#2f4fa8] transition-colors"
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password}</p>}
            </div>

            {/* Login Button */}
            <button
              type="submit"
              disabled={processing}
              className="w-full bg-[#2f4fa8] hover:bg-[#264190] text-white py-3.5 rounded-lg font-bold shadow-lg shadow-[#2f4fa8]/20 transition-all transform active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {processing ? 'Logging in...' : 'Log In'}
            </button>

            {/* Forgot Password */}
            <div className="flex justify-between">
              <div>
                <button
                  type="button"
                  onClick={() => navigate('/school/pulau-serai')}
                  className="flex items-center gap-1 text-sm font-semibold text-[#2f4fa8] hover:text-[#264190] transition-colors bg-transparent border-none cursor-pointer hover:underline"
                >
                  <ArrowLeft size={16} /> Back
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setView('forgot-password')}
                  className="text-sm font-semibold text-[#c53336] hover:text-[#a02224] transition-colors bg-transparent border-none cursor-pointer hover:underline"
                >
                  Forgot Your Password?
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="mt-auto pt-8 flex justify-between items-center text-xs text-gray-400">
          <p>Copyright © 2026 I-HADIR System.</p>
          <a href="#" className="hover:text-[#2f4fa8] transition-colors">Privacy Policy</a>
        </div>
      </div>

      {/* Right Side - Image/Visual */}
      <div className="hidden lg:flex w-1/2 bg-[#2f4fa8] p-12 xl:p-16 flex-col justify-center relative overflow-hidden">
        {/* Background Patterns */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#c53336] rounded-full blur-[100px] opacity-20 -mr-20 -mt-20"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#cec43a] rounded-full blur-[100px] opacity-10 -ml-20 -mb-20"></div>

        <div className="relative z-10 text-center mb-12">
          <h2 className="text-3xl xl:text-4xl font-bold text-white mb-4">
            Smart Attendance Management
          </h2>
          <p className="text-blue-100/80 max-w-md mx-auto">
            Effortlessly track attendance, manage permissions, and generate reports in one place.
          </p>
        </div>

        <div className="relative z-10 rounded-2xl overflow-hidden shadow-2xl border-4 border-white/10 mx-auto max-w-lg transform hover:scale-105 transition-transform duration-700">
          <div className="absolute inset-0 bg-gradient-to-t from-[#2f4fa8]/50 to-transparent z-10"></div>
          <img
            src="/sk-pulau-serai-login.jpg"
            alt="Students Learning"
            className="w-full h-auto object-cover"
          />
          <div className="absolute bottom-6 left-6 z-20 text-left">
            <div className="bg-[#c53336] text-white text-xs font-bold px-3 py-1 rounded-full inline-block mb-2">
              Welcome to
            </div>
            <h3 className="text-2xl xl:text-3xl font-bold text-white mb-4">
              I-HADIR
            </h3>
            <p className="text-white font-medium text-lg">Sekolah Kebangsaan Pulau Serai</p>
          </div>
        </div>
      </div>
    </div>
  );
}