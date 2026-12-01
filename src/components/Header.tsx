import React, { useState } from 'react';
import {
  Volume2,
  VolumeX,
  BookOpen,
  Stethoscope,
  Sparkles,
  RotateCcw,
  Languages,
  Gauge,
  ShieldCheck,
  Activity,
  Users,
  Menu,
  X,
  ChevronDown,
  ChevronUp,
  Lock,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppLanguage, VoiceSpeed } from '../services/voiceService';
import { InstrumentConfig, PatientProfile } from '../types/clinical';
import { NoiseReductionControl } from './NoiseReductionControl';
import { ThriveFlourishLogo } from './ThriveFlourishLogo';

interface HeaderProps {
  currentLang: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  speed: VoiceSpeed;
  onSpeedChange: (speed: VoiceSpeed) => void;
  instruments: InstrumentConfig[];
  selectedInstrumentId: string;
  onSelectInstrument: (id: string) => void;
  viewMode: 'patient' | 'clinician' | 'individuals';
  onToggleViewMode: (mode: 'patient' | 'clinician' | 'individuals') => void;
  onResetSession: () => void;
  isAssessmentActive: boolean;
  patientProfile?: PatientProfile | null;
  onViewPayment?: () => void;
  hasPaid?: boolean;
  onOpenLiveVoice?: () => void;
  voiceIntroEnabled?: boolean;
  onToggleVoiceIntro?: (enabled: boolean) => void;
  interactionMode?: 'voice' | 'read_only';
  onInteractionModeChange?: (mode: 'voice' | 'read_only') => void;
  onOpenVerbatimQA?: () => void;
  individualsCount?: number;
  onOpenAdminAuthModal?: () => void;
  isPaymentExemptAdmin?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentLang,
  onLanguageChange,
  speed,
  onSpeedChange,
  instruments,
  selectedInstrumentId,
  onSelectInstrument,
  viewMode,
  onToggleViewMode,
  onResetSession,
  isAssessmentActive,
  patientProfile,
  onViewPayment,
  hasPaid,
  onOpenLiveVoice,
  voiceIntroEnabled,
  onToggleVoiceIntro,
  interactionMode = 'voice',
  onInteractionModeChange,
  onOpenVerbatimQA,
  individualsCount = 50,
  onOpenAdminAuthModal,
  isPaymentExemptAdmin = false,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { currentUser, isAdmin, isSuperAdmin, signOutUser } = useAuth();

  const handleClinicianClick = () => {
    onToggleViewMode('clinician');
  };

  const handleIndividualsClick = () => {
    onToggleViewMode('individuals');
  };

  return (
    <header className="bg-white/90 backdrop-blur-md border-b border-stone-200/80 sticky top-0 z-30 shadow-2xs transition-all">
      {/* ============================================================== */}
      {/* MOBILE COMPACT TOP BAR (< 768px): Strictly <= 52px height     */}
      {/* ============================================================== */}
      <div className="flex md:hidden items-center justify-between gap-2 px-3 py-1.5 min-h-[52px] landscape:min-h-[44px] landscape:py-1">
        {/* Left: Brand Icon + Title */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <ThriveFlourishLogo className="h-8 w-auto shrink-0" variant="icon" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-stone-900 truncate">ADHD Test</span>
              <span className="text-[10px] font-semibold text-purple-800 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 whitespace-nowrap shrink-0">
                {viewMode === 'patient' ? 'Patient' : viewMode === 'clinician' ? 'Clinician' : 'Admin'}
              </span>
              {currentUser && isSuperAdmin && (
                <span className="hidden xs:inline-block text-[9px] font-bold uppercase tracking-wide text-white bg-indigo-700 px-1.5 py-0.5 rounded shrink-0">
                  Super
                </span>
              )}
              {currentUser && isAdmin && !isSuperAdmin && (
                <span className="hidden xs:inline-block text-[9px] font-bold uppercase tracking-wide text-violet-900 bg-violet-100 border border-violet-200 px-1.5 py-0.5 rounded shrink-0">
                  Admin
                </span>
              )}
            </div>
            {!isPaymentExemptAdmin && patientProfile && hasPaid && (
              <p className="text-[10px] text-violet-700 truncate font-medium leading-tight">
                ✓ {patientProfile.fullName}
              </p>
            )}
          </div>
        </div>

        {/* Right: Quick Language Toggle / Live Voice / Hamburger Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Quick Language Toggle on Mobile Header (EN / HI / AS) */}
          <div className="inline-flex p-0.5 bg-stone-100 border border-stone-300 rounded-xl shadow-2xs">
            <button
              id="mobile-header-lang-en"
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`min-h-[38px] min-w-[34px] px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer touch-manipulation whitespace-nowrap ${
                currentLang === 'en'
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'text-stone-700 hover:text-stone-900'
              }`}
              title="Switch to English"
            >
              EN
            </button>
            <button
              id="mobile-header-lang-hi"
              type="button"
              onClick={() => onLanguageChange('hi')}
              className={`min-h-[38px] min-w-[34px] px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer touch-manipulation whitespace-nowrap ${
                currentLang === 'hi'
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'text-stone-700 hover:text-stone-900'
              }`}
              title="Switch to Hindi (हिन्दी)"
            >
              HI
            </button>
            <button
              id="mobile-header-lang-as"
              type="button"
              onClick={() => onLanguageChange('as')}
              className={`min-h-[38px] min-w-[34px] px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer touch-manipulation whitespace-nowrap ${
                currentLang === 'as'
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'text-stone-700 hover:text-stone-900'
              }`}
              title="Switch to Assamese (অসমীয়া)"
            >
              AS
            </button>
          </div>

          {onOpenLiveVoice && (
            <button
              type="button"
              onClick={onOpenLiveVoice}
              className="min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-2xs active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
              title="Live Voice AI"
              aria-label="Open Live Voice Companion"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-200 shrink-0" />
              <span className="text-[11px] hidden min-[400px]:inline">Live</span>
            </button>
          )}

          <button
            id="mobile-header-menu-toggle-btn"
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 transition-colors active:scale-95 cursor-pointer flex items-center justify-center min-h-[44px] min-w-[44px] touch-manipulation shrink-0"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5 text-stone-800" /> : <Menu className="w-5 h-5 text-stone-800" />}
          </button>
        </div>
      </div>

      {/* MOBILE SLIDE-DOWN DRAWER (< 768px) */}
      {mobileMenuOpen && (
        <div className="block md:hidden border-t border-stone-200 bg-white/98 backdrop-blur-lg px-4 py-3.5 shadow-xl space-y-3.5 animate-in slide-in-from-top-2 duration-150 max-h-[82dvh] overflow-y-auto overscroll-contain">
          {/* 1. View Mode Switch */}
          <div>
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block mb-1.5">
              Select View Mode
            </span>
            <div className="grid grid-cols-3 gap-1.5 bg-stone-100 p-1 rounded-xl border border-stone-200/80">
              <button
                type="button"
                onClick={() => {
                  onToggleViewMode('patient');
                  setMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'patient'
                    ? 'bg-white text-purple-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Volume2 className="w-4 h-4 text-purple-700 mb-0.5" />
                <span className="text-[11px]">Patient</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleClinicianClick();
                }}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'clinician'
                    ? 'bg-white text-indigo-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Stethoscope className="w-4 h-4 text-indigo-700 mb-0.5" />
                  {!isAdmin && <Lock className="w-2.5 h-2.5 text-stone-400" />}
                </div>
                <span className="text-[11px]">Clinician</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleIndividualsClick();
                }}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'individuals'
                    ? 'bg-white text-purple-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Users className="w-4 h-4 text-purple-700 mb-0.5" />
                  {!isAdmin && <Lock className="w-2.5 h-2.5 text-stone-400" />}
                </div>
                <span className="text-[11px]">
                  {isAdmin ? `Admin CRM (${individualsCount})` : 'Admin CRM'}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Language Selector */}
          <div>
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block mb-1.5">
              Assessment Language
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onLanguageChange('en');
                  setMobileMenuOpen(false);
                }}
                className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer touch-manipulation ${
                  currentLang === 'en'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                <span>English</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLanguageChange('hi');
                  setMobileMenuOpen(false);
                }}
                className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer touch-manipulation ${
                  currentLang === 'hi'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                <span>हिन्दी</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLanguageChange('as');
                  setMobileMenuOpen(false);
                }}
                className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer touch-manipulation ${
                  currentLang === 'as'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                <span>অসমীয়া</span>
              </button>
            </div>
          </div>

          {/* 3. Speech Speed */}
          <div>
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block mb-1.5">
              Speech Speed
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['slow', 'normal', 'fast'] as VoiceSpeed[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onSpeedChange(sp)}
                  className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer touch-manipulation ${
                    speed === sp ||
                    (sp === 'slow' && speed === '0.75x') ||
                    (sp === 'normal' && speed === '1.0x') ||
                    (sp === 'fast' && (speed === '1.25x' || speed === '1.5x'))
                      ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <span>{sp === 'slow' ? 'Slow 0.75x' : sp === 'fast' ? 'Fast 1.25x' : 'Normal 1.0x'}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 3b. Clinical Assessment Scale Switcher */}
          <div>
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block mb-1.5">
              Assessment Scale
            </span>
            <div className="grid grid-cols-1 gap-1.5 mb-2">
              <button
                type="button"
                onClick={() => {
                  onSelectInstrument('SNAP-IV-26');
                  setMobileMenuOpen(false);
                }}
                className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer touch-manipulation ${
                  selectedInstrumentId === 'SNAP-IV-26'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                ADHD Test (SNAP-IV 26-Item)
              </button>
            </div>
            {instruments.length > 1 && (
              <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 min-h-[44px]">
                <Activity className="w-4 h-4 text-purple-700 shrink-0" />
                <select
                  aria-label="Select Clinical Scale"
                  value={selectedInstrumentId}
                  onChange={(e) => {
                    onSelectInstrument(e.target.value);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full bg-transparent text-base sm:text-xs font-bold text-stone-900 focus:outline-hidden cursor-pointer"
                >
                  {instruments.map((inst) => (
                    <option key={inst.instrument_id} value={inst.instrument_id}>
                      {inst.instrument_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 3c. Interaction Mode (Voice vs Read Only), Voice Intro & Noise Reduction */}
          <div className="space-y-2.5">
            {onInteractionModeChange && (
              <div>
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block mb-1.5">
                  Assessment Mode
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onInteractionModeChange('voice');
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                      interactionMode === 'voice'
                        ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Voice Guided</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInteractionModeChange('read_only');
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                      interactionMode === 'read_only'
                        ? 'bg-stone-800 text-white border-stone-800 shadow-xs'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Read Only</span>
                  </button>
                </div>
              </div>
            )}

            {onToggleVoiceIntro && typeof voiceIntroEnabled === 'boolean' && (
              <div className="flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 min-h-[48px]">
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
                  {voiceIntroEnabled ? (
                    <Volume2 className="w-4 h-4 text-purple-700 shrink-0" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-stone-400 shrink-0" />
                  )}
                  <span>Voice Intro Guidance</span>
                </div>
                <div className="inline-flex bg-white p-0.5 rounded-lg border border-stone-200">
                  <button
                    type="button"
                    onClick={() => onToggleVoiceIntro(true)}
                    className={`min-h-[36px] min-w-[44px] px-2.5 rounded-md text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                      voiceIntroEnabled ? 'bg-purple-700 text-white' : 'text-stone-600'
                    }`}
                  >
                    ON
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleVoiceIntro(false)}
                    className={`min-h-[36px] min-w-[44px] px-2.5 rounded-md text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                      !voiceIntroEnabled ? 'bg-stone-800 text-white' : 'text-stone-600'
                    }`}
                  >
                    OFF
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 min-h-[48px]">
              <span className="text-xs font-bold text-stone-700">Voice &amp; Noise Filter</span>
              <NoiseReductionControl />
            </div>

            {onOpenVerbatimQA && (
              <button
                type="button"
                onClick={() => {
                  onOpenVerbatimQA();
                  setMobileMenuOpen(false);
                }}
                className="w-full min-h-[44px] py-2 px-3 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
              >
                <BookOpen className="w-4 h-4 text-purple-700" />
                <span>View Verbatim Questions &amp; Options</span>
              </button>
            )}
          </div>

          {/* 4. Admin / Super Admin Account, Payment & Session Reset */}
          <div className="pt-2 border-t border-stone-200 flex flex-col gap-2">
            {onViewPayment && !isPaymentExemptAdmin && (
              <button
                type="button"
                onClick={() => {
                  onViewPayment();
                  setMobileMenuOpen(false);
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
              >
                <span>View Registration & Payment Details</span>
              </button>
            )}

            {currentUser && isAdmin ? (
              <div
                className={`p-3 rounded-xl border space-y-2 ${
                  isSuperAdmin
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                    : 'bg-violet-50 border-violet-200 text-violet-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ShieldCheck
                      className={`w-4 h-4 shrink-0 ${
                        isSuperAdmin ? 'text-indigo-700' : 'text-violet-700'
                      }`}
                    />
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide shrink-0 ${
                        isSuperAdmin
                          ? 'bg-indigo-700 text-white'
                          : 'bg-violet-700 text-white'
                      }`}
                    >
                      {isSuperAdmin ? 'Super Admin' : 'Admin'}
                    </span>
                    {currentUser.adminUserId && (
                      <span className="font-mono text-[10px] font-bold opacity-80 truncate">
                        {currentUser.adminUserId}
                      </span>
                    )}
                  </div>
                </div>
                <p className="font-mono text-[11px] font-semibold truncate">{currentUser.email}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleIndividualsClick();
                    }}
                    className={`min-h-[40px] py-1.5 px-2.5 rounded-lg text-xs font-bold text-white transition-colors cursor-pointer touch-manipulation ${
                      isSuperAdmin
                        ? 'bg-indigo-700 hover:bg-indigo-800'
                        : 'bg-purple-700 hover:bg-purple-800'
                    }`}
                  >
                    {isSuperAdmin ? 'Super Admin CRM' : 'Open Admin CRM'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      signOutUser();
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-[40px] py-1.5 px-2.5 rounded-lg border border-current/25 bg-white/80 hover:bg-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAdminAuthModal?.();
                }}
                className="w-full min-h-[44px] py-2 px-4 rounded-xl border border-purple-200 bg-purple-50 text-purple-900 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
              >
                <Lock className="w-4 h-4 text-purple-700" />
                <span>Admin CRM Login</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onResetSession();
                setMobileMenuOpen(false);
              }}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
            >
              <RotateCcw className="w-4 h-4 text-stone-200" />
              <span>Start New Assessment Session</span>
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TABLET & DESKTOP FULL HEADER (>= 768px): Clean 2-row on Tablet */}
      {/* ============================================================== */}
      <div className="hidden md:block max-w-7xl mx-auto px-4 sm:px-6">
        {/* Tier 1: Branding & Primary Global Actions */}
        <div className="py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-3 border-b border-stone-100">
          {/* Brand & Patient Context */}
          <div className="flex items-center space-x-4">
            <div className="flex items-center gap-3">
              <ThriveFlourishLogo className="h-10 sm:h-11 w-auto" variant="full" />
              <div className="h-8 w-px bg-stone-200 hidden sm:block" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <span className="text-xs sm:text-sm font-bold text-stone-800 tracking-tight">
                  Clinical Assessment Suite
                </span>
                {!isPaymentExemptAdmin && patientProfile && hasPaid && (
                  <button
                    id="header-paid-status-btn"
                    type="button"
                    onClick={onViewPayment}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 transition-colors cursor-pointer"
                    title="View registration & payment details"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-violet-500 mr-1.5" />
                    <span>Paid: {patientProfile.fullName}</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-stone-500 mt-0.5">
                ADHD Test screening with empathetic voice guidance
              </p>
            </div>
          </div>

          {/* Primary Right Actions */}
          <div className="flex items-center flex-wrap gap-2 text-xs">
            {/* View Mode Segmented Switch */}
            <div className="flex items-center rounded-lg bg-slate-100 p-1 border border-slate-200/80">
              <button
                id="header-view-patient-btn"
                type="button"
                onClick={() => onToggleViewMode('patient')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                  viewMode === 'patient'
                    ? 'bg-white text-purple-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 text-purple-700" />
                <span>Patient View</span>
              </button>
              <button
                id="header-view-clinician-btn"
                type="button"
                onClick={handleClinicianClick}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                  viewMode === 'clinician'
                    ? 'bg-white text-indigo-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5 text-indigo-700" />
                <span>Clinician & Audit</span>
                {!isAdmin && <Lock className="w-3 h-3 text-stone-400 ml-0.5" />}
              </button>
              <button
                id="header-view-individuals-btn"
                type="button"
                onClick={handleIndividualsClick}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                  viewMode === 'individuals'
                    ? 'bg-white text-purple-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Open Admin CRM Dashboard & Patient Assessment Records"
              >
                <Users className="w-3.5 h-3.5 text-purple-700" />
                <span>Admin CRM</span>
                {!isAdmin && <Lock className="w-3 h-3 text-stone-400 ml-0.5" />}
                {isAdmin && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                    {individualsCount}
                  </span>
                )}
              </button>
            </div>

            {/* Admin Authentication & Account Status */}
            {currentUser && isAdmin ? (
              <div
                id="header-admin-badge"
                className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border ${
                  isSuperAdmin
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                    : 'bg-violet-50 border-violet-200 text-violet-900'
                }`}
              >
                <ShieldCheck
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSuperAdmin ? 'text-indigo-700' : 'text-violet-700'
                  }`}
                />
                {isSuperAdmin && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-700 text-white text-[9px] uppercase font-bold tracking-wide">
                    Super Admin
                  </span>
                )}
                <span className="font-mono text-[11px] font-bold truncate max-w-[150px]" title={currentUser.email || ''}>
                  {currentUser.email}
                </span>
                <button
                  type="button"
                  onClick={signOutUser}
                  className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold transition-colors cursor-pointer ${
                    isSuperAdmin
                      ? 'text-indigo-800 hover:bg-indigo-100'
                      : 'text-violet-800 hover:bg-violet-100'
                  }`}
                  title="Sign out of administrator session"
                >
                  Sign Out
                </button>
              </div>
            ) : currentUser && !isAdmin ? (
              <div
                id="header-nonadmin-badge"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="text-[11px] font-semibold truncate max-w-[120px]" title={currentUser.email || ''}>
                  {currentUser.email?.split('@')[0]}
                </span>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="text-[10px] underline ml-1 cursor-pointer font-semibold"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                id="header-admin-login-btn"
                type="button"
                onClick={onOpenAdminAuthModal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 hover:border-stone-300 bg-stone-50 hover:bg-white text-stone-700 hover:text-stone-900 font-semibold transition-all cursor-pointer shadow-2xs"
                title="Admin portal login for patient reports"
              >
                <Lock className="w-3.5 h-3.5 text-stone-500" />
                <span>Admin Login</span>
              </button>
            )}

            {/* Real-time Gemini Live Voice Conversation */}
            {onOpenLiveVoice && (
              <button
                id="header-open-live-voice-btn"
                type="button"
                onClick={onOpenLiveVoice}
                className="min-h-[38px] lg:min-h-[32px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-700 to-purple-800 hover:from-purple-800 hover:to-purple-900 text-white font-semibold shadow-xs transition-all border border-purple-600 cursor-pointer whitespace-nowrap shrink-0"
                title="Open real-time voice conversation in Hindi, Assamese & English (Gemini Live API)"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-200 shrink-0" />
                <span>Live Voice</span>
                <span className="hidden xl:inline-block px-1.5 py-0.5 rounded text-[10px] bg-purple-900/60 text-purple-100 font-medium">
                  हिन्दी • অসমীয়া • EN
                </span>
              </button>
            )}


            {/* Reset Session Button */}
            <button
              id="header-reset-session-btn"
              type="button"
              onClick={onResetSession}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-stone-900 hover:bg-black text-white font-bold text-xs shadow-xs hover:shadow transition-all active:scale-98 cursor-pointer border border-stone-900"
              title="Start a new session"
            >
              <RotateCcw className="w-3.5 h-3.5 text-stone-200 stroke-[2.5]" />
              <span className="font-bold">New Session</span>
            </button>
          </div>
        </div>

        {/* Tier 2: Dedicated Clinical Scale & Voice Tuning Controls */}
        <div className="py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          {/* Left: Quick Switchers between Primary Tests & Full Selector */}
          <div className="flex items-center flex-wrap gap-2">
            {/* Primary Assessments Quick Tabs */}
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              <button
                id="header-select-hdrs-btn"
                type="button"
                onClick={() => onSelectInstrument('SNAP-IV-26')}
                className={`px-3 py-1 rounded-md font-bold text-xs transition-all cursor-pointer ${
                  selectedInstrumentId === 'SNAP-IV-26'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
                title="Switch to ADHD Test (SNAP-IV 26-Item Rating Scale)"
              >
                ADHD Test (SNAP-IV)
              </button>
            </div>

            {/* Other Clinical Scales Dropdown */}
            <div className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <Activity className="w-3.5 h-3.5 text-purple-700" />
              <label htmlFor="instrument-select" className="text-slate-500 font-medium whitespace-nowrap">
                Scale:
              </label>
              <select
                id="instrument-select"
                value={selectedInstrumentId}
                onChange={(e) => onSelectInstrument(e.target.value)}
                className="bg-transparent text-slate-900 font-bold focus:outline-hidden cursor-pointer"
              >
                {instruments.map((inst) => (
                  <option key={inst.instrument_id} value={inst.instrument_id}>
                    {inst.instrument_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right: Language, Pace & Noise Controls */}
          <div className="flex items-center flex-wrap gap-2">
            {/* Language Selector */}
            <div className="flex items-center space-x-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
              <Languages className="w-3.5 h-3.5 text-slate-400 ml-1.5 shrink-0" />
              <button
                id="header-lang-en-btn"
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`min-h-[34px] lg:min-h-[28px] px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  currentLang === 'en'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                id="header-lang-hi-btn"
                type="button"
                onClick={() => onLanguageChange('hi')}
                className={`min-h-[34px] lg:min-h-[28px] px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  currentLang === 'hi'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिन्दी
              </button>
              <button
                id="header-lang-as-btn"
                type="button"
                onClick={() => onLanguageChange('as')}
                className={`min-h-[34px] lg:min-h-[28px] px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  currentLang === 'as'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                অসমীয়া
              </button>
            </div>

            {/* Speech Rate Control */}
            <div className="flex items-center space-x-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
              <Gauge className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
              <button
                id="header-speed-slow-btn"
                type="button"
                onClick={() => onSpeedChange('slow')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  speed === 'slow'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Slow Pace (0.75x)"
              >
                Slow
              </button>
              <button
                id="header-speed-normal-btn"
                type="button"
                onClick={() => onSpeedChange('normal')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  speed === 'normal'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Gentle Normal Pace (0.85x)"
              >
                Normal
              </button>
              <button
                id="header-speed-fast-btn"
                type="button"
                onClick={() => onSpeedChange('fast')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  speed === 'fast'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Conversational Pace (1.0x)"
              >
                Fast
              </button>
            </div>

            {/* Voice Isolation & Outside Noise Reduction Control */}
            <NoiseReductionControl />

            {/* Voice vs Read Only Interaction Mode Toggle */}
            {onInteractionModeChange && (
              <div
                id="header-interaction-mode-toggle"
                className="flex items-center space-x-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5"
                title="Assessment Mode: Choose between interactive Voice assistance or silent Read Only mode"
              >
                <button
                  id="header-mode-voice-btn"
                  type="button"
                  onClick={() => onInteractionModeChange('voice')}
                  className={`px-2.5 py-1 rounded-md font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                    interactionMode === 'voice'
                      ? 'bg-purple-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                  title="Voice mode: Audio spoken questions, assistant companion, and speech recognition"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Voice</span>
                </button>
                <button
                  id="header-mode-readonly-btn"
                  type="button"
                  onClick={() => onInteractionModeChange('read_only')}
                  className={`px-2.5 py-1 rounded-md font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                    interactionMode === 'read_only'
                      ? 'bg-stone-800 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                  title="Read Only mode: Silent on-screen reading without spoken audio"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Read Only</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
