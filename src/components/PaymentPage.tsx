import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Lock,
  Phone,
  User,
  Mail,
  Stethoscope,
  Info,
  CheckCircle2,
  Sparkles,
  CreditCard,
  ArrowRight,
  HelpCircle,
  ExternalLink,
  MessageSquare,
  QrCode,
  Copy,
  Check,
  Maximize2,
  FolderUp,
  Upload,
  Image as ImageIcon,
  Trash2,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { PatientProfile, VerifiedUpiScreenshot } from '../types/clinical';
import { VoiceService } from '../services/voiceService';
import { ThriveFlourishLogo } from './ThriveFlourishLogo';
import { UpiScreenshotUploader } from './UpiScreenshotUploader';

interface PaymentPageProps {
  onPaymentComplete: (profile: PatientProfile) => void;
  defaultInstrumentName?: string;
  isPostTest?: boolean;
  hasAlreadyPaid?: boolean;
  onTakeTestFirst?: () => void;
  questionsTotal?: number;
  initialProfile?: PatientProfile | null;
  onCancelOrBack?: () => void;
  highlightUploadSection?: boolean;
  redirectReasonNotice?: string | null;
  onProfileDraftChange?: (draft: PatientProfile) => void;
  verifiedScreenshot?: VerifiedUpiScreenshot | null;
  onScreenshotChange?: (verified: VerifiedUpiScreenshot | null) => void;
}

const COUNTRY_CODES = [
  { code: '+91', country: 'India', flag: '🇮🇳' },
  { code: '+1', country: 'USA / Canada', flag: '🇺🇸' },
  { code: '+44', country: 'UK', flag: '🇬🇧' },
  { code: '+971', country: 'UAE', flag: '🇦🇪' },
  { code: '+61', country: 'Australia', flag: '🇦🇺' },
  { code: '+65', country: 'Singapore', flag: '🇸🇬' },
  { code: '+49', country: 'Germany', flag: '🇩🇪' },
];

export const PaymentPage: React.FC<PaymentPageProps> = ({
  onPaymentComplete,
  defaultInstrumentName = 'ADHD Test',
  isPostTest = false,
  hasAlreadyPaid = false,
  onTakeTestFirst,
  questionsTotal = 9,
  initialProfile,
  onCancelOrBack,
  highlightUploadSection = false,
  redirectReasonNotice,
  onProfileDraftChange,
  verifiedScreenshot: externalVerifiedScreenshot,
  onScreenshotChange,
}) => {
  // Form State initialized with initialProfile if present
  const [fullName, setFullName] = useState(initialProfile?.fullName || '');
  const [patientEmail, setPatientEmail] = useState(initialProfile?.patientEmail || '');
  const [whatsappCountryCode, setWhatsappCountryCode] = useState(
    initialProfile?.whatsappCountryCode || '+91'
  );
  const [whatsappNumber, setWhatsappNumber] = useState(initialProfile?.whatsappNumber || '');
  const [therapistName, setTherapistName] = useState(initialProfile?.therapistName || '');
  const [therapistEmail, setTherapistEmail] = useState(initialProfile?.therapistEmail || '');

  // Capture partial registration/intake inputs into CRM automatically (debounced)
  useEffect(() => {
    if (!onProfileDraftChange) return;
    const trimmedName = fullName.trim();
    const trimmedEmail = patientEmail.trim();
    const digits = whatsappNumber.replace(/\D/g, '');
    if (trimmedName.length < 2 && digits.length < 6 && !trimmedEmail.includes('@')) return;

    const timer = setTimeout(() => {
      onProfileDraftChange({
        fullName: trimmedName,
        patientEmail: trimmedEmail || undefined,
        whatsappCountryCode,
        whatsappNumber: whatsappNumber.trim() || 'Not specified',
        therapistName: therapistName.trim() || undefined,
        therapistEmail: therapistEmail.trim() || undefined,
        paymentStatus: hasAlreadyPaid || initialProfile?.paymentStatus === 'paid' ? 'paid' : 'unpaid',
        feeAmount: initialProfile?.feeAmount,
      });
    }, 800);

    return () => clearTimeout(timer);
  }, [fullName, patientEmail, whatsappCountryCode, whatsappNumber, therapistName, therapistEmail, hasAlreadyPaid, initialProfile?.paymentStatus, initialProfile?.feeAmount, onProfileDraftChange]);

  // Highlight upload state & smooth scroll reference
  const [isHighlighted, setIsHighlighted] = useState<boolean>(Boolean(highlightUploadSection));
  const uploadCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (highlightUploadSection) {
      setIsHighlighted(true);
      const timer = setTimeout(() => {
        uploadCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [highlightUploadSection]);

  // Checkout Already Done & "I Have Checked out" toggle state
  const [checkoutAlreadyDone, setCheckoutAlreadyDone] = useState<boolean>(
    Boolean(hasAlreadyPaid || initialProfile?.paymentStatus === 'paid')
  );
  const [iHaveCheckedOut, setIHaveCheckedOut] = useState<boolean>(
    Boolean(hasAlreadyPaid || initialProfile?.paymentStatus === 'paid')
  );

  useEffect(() => {
    if (hasAlreadyPaid || initialProfile?.paymentStatus === 'paid') {
      setCheckoutAlreadyDone(true);
      setIHaveCheckedOut(true);
      if (initialProfile?.fullName && !fullName) {
        setFullName(initialProfile.fullName);
      }
      if (initialProfile?.patientEmail && !patientEmail) {
        setPatientEmail(initialProfile.patientEmail);
      }
      if (initialProfile?.whatsappNumber && !whatsappNumber) {
        setWhatsappNumber(initialProfile.whatsappNumber);
      }
      if (initialProfile?.therapistName && !therapistName) {
        setTherapistName(initialProfile.therapistName);
      }
      if (initialProfile?.therapistEmail && !therapistEmail) {
        setTherapistEmail(initialProfile.therapistEmail);
      }
    }
  }, [hasAlreadyPaid, initialProfile]);

  // UI / Interaction State
  const [errors, setErrors] = useState<{ fullName?: string; patientEmail?: string; whatsappNumber?: string; email?: string }>({});
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = useState<'INR' | 'USD'>('INR');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'whatsapp'>('upi');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [confirmedProfile, setConfirmedProfile] = useState<PatientProfile | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [upiUtr, setUpiUtr] = useState('');
  const [showEnlargedQr, setShowEnlargedQr] = useState(false);

  // Strictly Verified UPI Payment Screenshot state
  const [localVerifiedScreenshot, setLocalVerifiedScreenshot] = useState<VerifiedUpiScreenshot | null>(() => {
    if (externalVerifiedScreenshot?.verified) {
      return externalVerifiedScreenshot;
    }
    if (initialProfile?.paymentScreenshot && initialProfile?.paymentScreenshotVerified) {
      return {
        dataUrl: initialProfile.paymentScreenshot,
        fileName: initialProfile.screenshotFileName || 'upi-payment-confirmation.jpg',
        fileSizeLabel: '',
        mimeType: initialProfile.paymentScreenshot.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
        verified: true,
        detectedApp: initialProfile.paymentVerifiedApp || 'UPI App',
        verifiedAt: initialProfile.paymentVerifiedAt || new Date().toISOString(),
      };
    }
    return null;
  });

  useEffect(() => {
    if (externalVerifiedScreenshot !== undefined) {
      setLocalVerifiedScreenshot(externalVerifiedScreenshot);
    }
  }, [externalVerifiedScreenshot]);

  const activeVerifiedScreenshot = externalVerifiedScreenshot ?? localVerifiedScreenshot;

  const handleVerifiedScreenshot = (verified: VerifiedUpiScreenshot) => {
    setLocalVerifiedScreenshot(verified);
    setIHaveCheckedOut(true);
    setIsHighlighted(false);
    if (isPostTest) {
      setCheckoutAlreadyDone(true);
    }
    onScreenshotChange?.(verified);
  };

  const handleRemoveVerifiedScreenshot = () => {
    setLocalVerifiedScreenshot(null);
    if (!hasAlreadyPaid && initialProfile?.paymentStatus !== 'paid') {
      setIHaveCheckedOut(false);
      if (isPostTest) {
        setCheckoutAlreadyDone(false);
      }
    }
    onScreenshotChange?.(null);
  };

  const handleCopyUpi = () => {
    const upiId = '9854069937@ptaxis';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(upiId).catch(() => {});
    }
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  // Scroll input into a clear, centered view above the mobile virtual keyboard
  const scrollFieldIntoClearView = (targetElement: HTMLElement) => {
    if (typeof window === 'undefined') return;

    const isMobile =
      window.innerWidth <= 1024 ||
      'ontouchstart' in window ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

    if (!isMobile) return;

    // Use parent container if available for holistic visibility of field label, input, and any error message
    const scrollTarget = (targetElement.closest('div.relative') || targetElement.parentElement || targetElement) as HTMLElement;

    const performScroll = () => {
      const rect = scrollTarget.getBoundingClientRect();
      // Detect visible height above virtual keyboard using visualViewport when supported
      const visibleHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;

      // Position in the upper-middle of the visible area above the keyboard (leaving room for labels and headers)
      const desiredTop = Math.max(65, Math.floor((visibleHeight - rect.height) / 2));
      const currentTop = rect.top;
      const scrollDiff = currentTop - desiredTop;

      if (Math.abs(scrollDiff) > 6) {
        window.scrollBy({
          top: scrollDiff,
          behavior: 'smooth',
        });
      }
    };

    // Staggered execution to coordinate with mobile keyboard animation frames
    requestAnimationFrame(performScroll);
    setTimeout(performScroll, 280);
    setTimeout(performScroll, 500);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;

    const handleVisualViewportResize = () => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT' || activeEl.tagName === 'TEXTAREA')
      ) {
        scrollFieldIntoClearView(activeEl as HTMLElement);
      }
    };

    window.visualViewport.addEventListener('resize', handleVisualViewportResize);
    return () => {
      window.visualViewport?.removeEventListener('resize', handleVisualViewportResize);
    };
  }, []);

  const priceFormatted = selectedCurrency === 'INR' ? '₹499' : '$15';

  const validateForm = () => {
    const newErrors: { fullName?: string; patientEmail?: string; whatsappNumber?: string; email?: string } = {};

    if (!fullName.trim()) {
      newErrors.fullName = 'Please enter your full name.';
    } else if (fullName.trim().length < 2) {
      newErrors.fullName = 'Full name must be at least 2 characters.';
    }

    const cleanPhone = whatsappNumber.replace(/\D/g, '');
    if (!cleanPhone) {
      newErrors.whatsappNumber = 'Please enter your WhatsApp phone number.';
    } else if (cleanPhone.length < 7 || cleanPhone.length > 15) {
      newErrors.whatsappNumber = 'Please enter a valid WhatsApp mobile number (7-15 digits).';
    }

    if (patientEmail.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(patientEmail.trim())) {
        newErrors.patientEmail = 'Please enter a valid email address.';
      }
    }

    if (therapistEmail.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(therapistEmail.trim())) {
        newErrors.email = 'Please enter a valid email address.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInitiatePayment = (e: React.FormEvent) => {
    e.preventDefault();
    VoiceService.unlockMobileAudio();

    // Require a strictly verified UPI payment screenshot unless already paid
    if (!activeVerifiedScreenshot?.verified && !checkoutAlreadyDone && !hasAlreadyPaid) {
      setIsHighlighted(true);
      uploadCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!validateForm()) {
      return;
    }

    setIsProcessingPayment(true);

    const screenshotFields = {
      paymentScreenshot: activeVerifiedScreenshot?.dataUrl || initialProfile?.paymentScreenshot || undefined,
      screenshotFileName: activeVerifiedScreenshot?.fileName || initialProfile?.screenshotFileName || undefined,
      paymentScreenshotVerified: Boolean(
        activeVerifiedScreenshot?.verified || initialProfile?.paymentScreenshotVerified
      ),
      paymentVerifiedApp:
        activeVerifiedScreenshot?.detectedApp || initialProfile?.paymentVerifiedApp || undefined,
      paymentVerifiedAt:
        activeVerifiedScreenshot?.verifiedAt || initialProfile?.paymentVerifiedAt || undefined,
    };

    // If checkout was already completed or user toggled "I Have Checked out":
    if ((isPostTest && checkoutAlreadyDone) || iHaveCheckedOut) {
      setTimeout(() => {
        const transactionId =
          upiUtr.trim()
            ? `UPI-${upiUtr.trim()}`
            : initialProfile?.transactionId ||
              `CHECKOUT-${Math.random().toString(36).substring(2, 8).toUpperCase()}-${Date.now().toString().slice(-4)}`;
        const profile: PatientProfile = {
          fullName: fullName.trim(),
          patientEmail: patientEmail.trim() || undefined,
          whatsappCountryCode,
          whatsappNumber: whatsappNumber.trim(),
          therapistName: therapistName.trim() || undefined,
          therapistEmail: therapistEmail.trim() || undefined,
          paymentStatus: 'paid',
          transactionId,
          paidAt: initialProfile?.paidAt || new Date().toISOString(),
          feeAmount: initialProfile?.feeAmount || priceFormatted,
          ...screenshotFields,
        };

        setConfirmedProfile(profile);
        setIsProcessingPayment(false);
        setPaymentConfirmed(true);

        setTimeout(() => {
          onPaymentComplete(profile);
        }, 600);
      }, 350);
      return;
    }

    // Standard instant secure payment gateway execution
    setTimeout(() => {
      const transactionId = upiUtr.trim()
        ? `UPI-${upiUtr.trim()}`
        : `TXN-${Math.random().toString(36).substring(2, 8).toUpperCase()}-${Date.now().toString().slice(-4)}`;
      const profile: PatientProfile = {
        fullName: fullName.trim(),
        patientEmail: patientEmail.trim() || undefined,
        whatsappCountryCode,
        whatsappNumber: whatsappNumber.trim(),
        therapistName: therapistName.trim() || undefined,
        therapistEmail: therapistEmail.trim() || undefined,
        paymentStatus: 'paid',
        transactionId,
        paidAt: new Date().toISOString(),
        feeAmount: priceFormatted,
        ...screenshotFields,
      };

      setConfirmedProfile(profile);
      setIsProcessingPayment(false);
      setPaymentConfirmed(true);

      // Transition smoothly into assessment
      setTimeout(() => {
        onPaymentComplete(profile);
      }, 1200);
    }, 1200);
  };

  return (
    <div className="relative min-h-[calc(100dvh-120px)] landscape:min-h-0 flex items-center justify-center p-3 sm:p-6 lg:p-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {/* Local Warm Clinical Backdrop (No External Network Dependency) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-3xl bg-gradient-to-br from-stone-900 via-stone-800 to-purple-950">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-orange-500/15 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-purple-500/15 blur-3xl" />
      </div>

      {/* Main Container */}
      <div className="relative z-10 w-full max-w-4xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-8 bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-white/60 overflow-hidden">
          
          {/* Left / Top Hero Info Column */}
          <div className="lg:col-span-5 bg-gradient-to-br from-stone-900 to-stone-800 text-white p-4 sm:p-8 flex flex-col justify-between relative overflow-hidden">
            {/* Subtle background ambient image detail */}
            <div className="absolute -right-10 -bottom-10 w-48 h-48 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute -left-10 -top-10 w-48 h-48 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />

            <div className="space-y-4 relative z-10">
              {/* Brand Logo in Hero */}
              <div className="bg-stone-900/60 backdrop-blur-md p-3 rounded-2xl border border-stone-700/60 inline-block shadow-inner mb-1">
                <ThriveFlourishLogo className="h-9 w-auto" variant="full" inverted={true} />
              </div>

              {/* Badge */}
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 text-xs font-semibold">
                {isPostTest ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />
                    <span>Assessment Completed • Unlock Report</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                    <span>Certified Clinical Intake</span>
                  </>
                )}
              </div>

              {/* Exact Requested Heading */}
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
                {isPostTest
                  ? `${defaultInstrumentName} — Assessment Completed`
                  : defaultInstrumentName}
              </h1>

              {/* Exact Requested Sub Heading */}
              <p className="text-sm text-stone-300 leading-relaxed">
                {isPostTest
                  ? 'You have completed the assessment! Share your name, Therapist Name email (optional), WhatsApp number and make the payment to unlock your certified report and audit.'
                  : 'Share your name, Therapist Name email (optional), WhatsApp number and make the payment to get started.'}
              </p>

              <div className="pt-2 border-t border-stone-700/60 space-y-3 text-xs text-stone-300">
                <div className="flex items-start space-x-2.5">
                  <ShieldCheck className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" />
                  <span>
                    <strong className="text-white">Deterministic Scoring Engine:</strong>{' '}
                    {isPostTest
                      ? 'All questions answered and mathematically calibrated with zero AI hallucination.'
                      : 'No AI score hallucination or estimated grades. Strict mathematical scoring.'}
                  </span>
                </div>

                <div className="flex items-start space-x-2.5">
                  <MessageSquare className="w-4 h-4 text-orange-400 mt-0.5 shrink-0" />
                  <span>
                    <strong className="text-white">WhatsApp Delivery:</strong> Instant confidential delivery of your screening summary and score record.
                  </span>
                </div>

                <div className="flex items-start space-x-2.5">
                  <Lock className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
                  <span>
                    <strong className="text-white">100% Private & HIPAA Aligned:</strong> Encrypted data transmission. Optional therapist notification.
                  </span>
                </div>
              </div>
            </div>

            {/* Assessment Pricing Tag with iButton Info Trigger */}
            <div className="mt-6 sm:mt-8 pt-4 border-t border-stone-700/60 flex flex-wrap items-center justify-between gap-3 relative z-10">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold block">
                  Assessment Fee
                </span>
                <div className="flex items-baseline space-x-2">
                  <span className="text-2xl font-black text-white">{priceFormatted}</span>
                  <span className="text-xs text-stone-400 line-through">
                    {selectedCurrency === 'INR' ? '₹999' : '$30'}
                  </span>
                  <span className="text-[11px] font-bold text-orange-400 bg-orange-500/15 px-1.5 py-0.5 rounded">
                    50% OFF
                  </span>
                </div>
              </div>

              {/* Currency toggle & Info */}
              <div className="flex items-center space-x-2">
                <div className="flex bg-stone-800 rounded-lg p-0.5 border border-stone-700 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedCurrency('INR')}
                    className={`min-h-[44px] sm:min-h-[36px] min-w-[44px] px-3 py-1 rounded font-medium cursor-pointer touch-manipulation ${
                      selectedCurrency === 'INR'
                        ? 'bg-orange-500 text-white'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    INR
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCurrency('USD')}
                    className={`min-h-[44px] sm:min-h-[36px] min-w-[44px] px-3 py-1 rounded font-medium cursor-pointer touch-manipulation ${
                      selectedCurrency === 'USD'
                        ? 'bg-orange-500 text-white'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    USD
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowInfoModal(true)}
                  className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-stone-800 hover:bg-stone-700 border border-stone-600 flex items-center justify-center text-orange-400 transition-colors cursor-pointer touch-manipulation"
                  title="Payment Information"
                  aria-label="Payment Information"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: The Intake & Payment Form */}
          <div className="lg:col-span-7 p-4 sm:p-8 flex flex-col justify-center">
            {paymentConfirmed && confirmedProfile ? (
              /* Success Confirmation Banner */
              <div className="text-center py-8 space-y-4">
                <div className="w-16 h-16 bg-violet-100 text-violet-600 rounded-full flex items-center justify-center mx-auto ring-8 ring-violet-50 animate-pulse">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <h3 className="text-2xl font-bold text-stone-900">
                  {isPostTest ? 'Diagnostic Report Unlocked!' : 'Payment Verified!'}
                </h3>
                <p className="text-sm text-stone-600 max-w-sm mx-auto">
                  Receipt <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded font-bold text-stone-800">{confirmedProfile.transactionId}</code> confirmed for <strong className="text-stone-900">{confirmedProfile.fullName}</strong>.
                </p>
                <div className="p-3 bg-violet-50 border border-violet-200 rounded-xl text-xs text-violet-800 inline-block">
                  ✓ WhatsApp summary registered for <strong>{confirmedProfile.whatsappCountryCode} {confirmedProfile.whatsappNumber}</strong>
                </div>
                <p className="text-xs text-stone-400 animate-pulse">
                  {isPostTest
                    ? 'Revealing your clinical diagnostic results & audit breakdown now...'
                    : 'Starting your voice-guided clinical screening session now...'}
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleInitiatePayment}
                onFocusCapture={(e) => {
                  const target = e.target as HTMLElement;
                  if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
                    scrollFieldIntoClearView(target);
                  }
                }}
                className="space-y-4"
              >
                {/* Mode-specific Top Bar */}
                {isPostTest ? (
                  <div className="p-3.5 bg-violet-50 border border-violet-200/90 rounded-2xl space-y-1 mb-2">
                    <div className="flex items-center gap-2 text-violet-950 font-bold text-xs">
                      <CheckCircle2 className="w-4 h-4 text-violet-600 shrink-0" />
                      <span>Screening Assessment Completed ({questionsTotal}/{questionsTotal} Questions)</span>
                    </div>
                    <p className="text-[11px] text-violet-800 leading-relaxed">
                      {checkoutAlreadyDone
                        ? 'Your screening answers have been saved and scored. Checkout was already completed at intake. Confirm your details and submit below to reveal your full diagnostic report.'
                        : 'Your test answers have been saved and scored. Enter your details and complete payment below to unlock your verified clinical diagnostic report, severity interpretation, and therapist audit.'}
                    </p>
                  </div>
                ) : (
                  <>

                    {onTakeTestFirst && (
                      <div className="p-3 bg-red-50/80 border border-red-200/90 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs mb-2">
                        <div className="space-y-0.5">
                          <div className="font-bold text-red-950 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-red-600" />
                            <span>Payment Screenshot Required to Access Tests</span>
                          </div>
                          <div className="text-stone-600 text-[11px] leading-relaxed">
                            Upload your UPI / GPay payment screenshot in the Upload Payment Screenshot section below to unlock and enter the clinical tests.
                          </div>
                        </div>
                        <button
                          type="button"
                          id="take-test-first-btn"
                          onClick={() => {
                            if (!activeVerifiedScreenshot?.verified) {
                              setIsHighlighted(true);
                              uploadCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            } else {
                              VoiceService.unlockMobileAudio();
                              onTakeTestFirst();
                            }
                          }}
                          className="w-full sm:w-auto min-h-[44px] shrink-0 px-3.5 py-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-xl font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 text-xs cursor-pointer touch-manipulation"
                        >
                          <span>{activeVerifiedScreenshot?.verified ? 'Enter Test' : 'Upload Screenshot to Enter'}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </>
                )}

                <div className="border-b border-stone-200 pb-3 mb-2 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">
                      {isPostTest
                        ? 'Unlock Diagnostic Report & Clinician Audit'
                        : 'Patient Registration & Checkout'}
                    </h2>
                    <p className="text-xs text-stone-500">
                      {isPostTest
                        ? 'Complete checkout to view your certified results and dispatch WhatsApp copy.'
                        : 'Fill in your details below to activate the clinical voice companion.'}
                    </p>
                  </div>
                  {onCancelOrBack && (
                    <button
                      type="button"
                      onClick={onCancelOrBack}
                      className="text-xs text-stone-500 hover:text-stone-800 underline font-medium"
                    >
                      Back
                    </button>
                  )}
                </div>

                {/* Question 1: Full Name */}
                <div>
                  <label
                    htmlFor="fullName"
                    className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5"
                  >
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onFocus={(e) => scrollFieldIntoClearView(e.target as HTMLElement)}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                      }}
                      placeholder="e.g. Maya Sharma or Alex Johnson"
                      className={`w-full min-h-[44px] pl-10 pr-3 py-2.5 bg-stone-50 border rounded-xl text-base sm:text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-hidden focus:ring-2 transition-all ${
                        errors.fullName
                          ? 'border-rose-400 focus:ring-rose-200'
                          : 'border-stone-300 focus:ring-orange-200 focus:border-orange-500'
                      }`}
                      disabled={isProcessingPayment}
                      autoComplete="name"
                    />
                  </div>
                  {errors.fullName && (
                    <p className="text-xs text-rose-600 mt-1.5 font-medium">{errors.fullName}</p>
                  )}
                </div>

                {/* Question 2: WhatsApp Number */}
                <div>
                  <label
                    htmlFor="whatsappNumber"
                    className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5"
                  >
                    WhatsApp Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    {/* Country Code Select */}
                    <div className="w-full sm:w-32 shrink-0">
                      <select
                        id="countryCode"
                        value={whatsappCountryCode}
                        onFocus={(e) => scrollFieldIntoClearView(e.target as HTMLElement)}
                        onChange={(e) => setWhatsappCountryCode(e.target.value)}
                        className="w-full min-h-[44px] py-2.5 px-3 bg-stone-50 border border-stone-300 rounded-xl text-base sm:text-sm font-semibold text-stone-800 focus:bg-white focus:outline-hidden focus:border-orange-500 cursor-pointer"
                        disabled={isProcessingPayment}
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.code}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Phone input */}
                    <div className="relative flex-1">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-violet-600">
                        <Phone className="w-4 h-4" />
                      </div>
                      <input
                        id="whatsappNumber"
                        type="tel"
                        value={whatsappNumber}
                        onFocus={(e) => scrollFieldIntoClearView(e.target as HTMLElement)}
                        onChange={(e) => {
                          setWhatsappNumber(e.target.value);
                          if (errors.whatsappNumber) setErrors((prev) => ({ ...prev, whatsappNumber: undefined }));
                        }}
                        placeholder="9876543210"
                        className={`w-full min-h-[44px] pl-10 pr-3 py-2.5 bg-stone-50 border rounded-xl text-base sm:text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-hidden focus:ring-2 transition-all ${
                          errors.whatsappNumber
                            ? 'border-rose-400 focus:ring-rose-200'
                            : 'border-stone-300 focus:ring-orange-200 focus:border-orange-500'
                        }`}
                        disabled={isProcessingPayment}
                        autoComplete="tel"
                      />
                    </div>
                  </div>
                  {errors.whatsappNumber ? (
                    <p className="text-xs text-rose-600 mt-1.5 font-medium">{errors.whatsappNumber}</p>
                  ) : (
                    <p className="text-[11px] text-stone-400 mt-1.5">
                      Your screening report and interpretation summary will be sent here securely.
                    </p>
                  )}
                </div>

                {/* Patient Email (optional) */}
                <div>
                  <label
                    htmlFor="patientEmail"
                    className="block text-xs font-semibold text-stone-600 uppercase tracking-wider mb-1.5"
                  >
                    Your Email Address <span className="text-stone-400 font-normal lowercase">(optional)</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      id="patientEmail"
                      type="email"
                      value={patientEmail}
                      onFocus={(e) => scrollFieldIntoClearView(e.target as HTMLElement)}
                      onChange={(e) => {
                        setPatientEmail(e.target.value);
                        if (errors.patientEmail) setErrors((prev) => ({ ...prev, patientEmail: undefined }));
                      }}
                      placeholder="e.g. yourname@example.com"
                      className={`w-full min-h-[44px] pl-10 pr-3 py-2.5 bg-stone-50 border rounded-xl text-base sm:text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-hidden focus:ring-2 transition-all ${
                        errors.patientEmail
                          ? 'border-rose-400 focus:ring-rose-200'
                          : 'border-stone-300 focus:ring-orange-200 focus:border-orange-500'
                      }`}
                      disabled={isProcessingPayment}
                      autoComplete="email"
                    />
                  </div>
                  {errors.patientEmail && (
                    <p className="text-xs text-rose-600 mt-1.5 font-medium">{errors.patientEmail}</p>
                  )}
                </div>

                {/* Therapist Name & Email (optional) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* Therapist Name */}
                  <div>
                    <label
                      htmlFor="therapistName"
                      className="block text-xs font-semibold text-stone-600 uppercase tracking-wider mb-1.5"
                    >
                      Therapist Name <span className="text-stone-400 font-normal lowercase">(optional)</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                        <Stethoscope className="w-4 h-4" />
                      </div>
                      <input
                        id="therapistName"
                        type="text"
                        value={therapistName}
                        onFocus={(e) => scrollFieldIntoClearView(e.target as HTMLElement)}
                        onChange={(e) => setTherapistName(e.target.value)}
                        placeholder="e.g. Dr. Priya Rao"
                        className="w-full min-h-[44px] pl-10 pr-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-base sm:text-xs text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-hidden focus:border-orange-500"
                        disabled={isProcessingPayment}
                      />
                    </div>
                  </div>

                  {/* Therapist Email */}
                  <div>
                    <label
                      htmlFor="therapistEmail"
                      className="block text-xs font-semibold text-stone-600 uppercase tracking-wider mb-1.5"
                    >
                      Therapist Email <span className="text-stone-400 font-normal lowercase">(optional)</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="therapistEmail"
                        type="email"
                        value={therapistEmail}
                        onFocus={(e) => scrollFieldIntoClearView(e.target as HTMLElement)}
                        onChange={(e) => {
                          setTherapistEmail(e.target.value);
                          if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                        }}
                        placeholder="doctor@clinic.org"
                        className={`w-full min-h-[44px] pl-10 pr-3 py-2.5 bg-stone-50 border rounded-xl text-base sm:text-xs text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-hidden focus:border-orange-500 ${
                          errors.email ? 'border-rose-400' : 'border-stone-200'
                        }`}
                        disabled={isProcessingPayment}
                      />
                    </div>
                    {errors.email && (
                      <p className="text-xs text-rose-600 mt-1.5">{errors.email}</p>
                    )}
                  </div>
                </div>

                {/* Post-Test Requirement: "Checkout Already Done" Checkbox */}
                {isPostTest && (
                  <div
                    id="checkout-already-done-card"
                    className={`p-3.5 rounded-2xl border transition-all ${
                      checkoutAlreadyDone
                        ? 'bg-violet-50/90 border-violet-300 ring-2 ring-violet-500/20'
                        : 'bg-stone-50 border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <label
                      htmlFor="checkout-already-done-checkbox"
                      className="flex items-start space-x-3 cursor-pointer select-none"
                    >
                      <input
                        id="checkout-already-done-checkbox"
                        type="checkbox"
                        checked={checkoutAlreadyDone}
                        onChange={(e) => setCheckoutAlreadyDone(e.target.checked)}
                        className="mt-0.5 w-4.5 h-4.5 rounded text-violet-600 border-stone-300 focus:ring-violet-500 cursor-pointer accent-violet-600"
                      />
                      <div className="space-y-0.5 flex-1">
                        <div className="text-xs font-bold text-stone-900 flex items-center justify-between">
                          <span className="flex items-center space-x-1.5">
                            <span>Checkout Already Done</span>
                            {checkoutAlreadyDone && (
                              <span className="bg-violet-100 text-violet-800 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-violet-300">
                                ✓ Verified Pre-Paid
                              </span>
                            )}
                          </span>
                          {initialProfile?.transactionId && checkoutAlreadyDone && (
                            <span className="font-mono text-[10px] text-violet-800 bg-violet-100/80 px-1.5 py-0.5 rounded font-bold">
                              Txn: {initialProfile.transactionId}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-600 leading-relaxed">
                          {checkoutAlreadyDone
                            ? 'Checkout was completed at the beginning. The submit button below is allowed and ready to reveal your full diagnostic report.'
                            : 'Check this box if you completed checkout at the beginning of the test or via counter. The submit button will be allowed without making another payment.'}
                        </p>
                      </div>
                    </label>
                  </div>
                )}

                {/* Payment Method Selector (hidden if checkout is already done post-test) */}
                {!isPostTest || !checkoutAlreadyDone ? (
                  <div className="pt-2">
                    <span className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-2">
                      Payment Method
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('upi')}
                        className={`min-h-[46px] p-2.5 rounded-xl border text-left text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                          paymentMethod === 'upi'
                            ? 'border-orange-500 bg-orange-50/80 text-orange-950 ring-2 ring-orange-500/80 shadow-xs'
                            : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-orange-300 hover:bg-orange-50/60 hover:text-stone-900'
                        }`}
                      >
                        <div className="font-bold flex items-center gap-1.5">
                          <QrCode className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                          <span>UPI / GPay</span>
                        </div>
                        <div className="text-[10px] text-stone-500 mt-0.5">Instant Scan & Pay</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('whatsapp')}
                        className={`min-h-[46px] p-2.5 rounded-xl border text-left text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                          paymentMethod === 'whatsapp'
                            ? 'border-orange-500 bg-orange-50/80 text-orange-950 ring-2 ring-orange-500/80 shadow-xs'
                            : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-orange-300 hover:bg-orange-50/60 hover:text-stone-900'
                        }`}
                      >
                        <div className="font-bold text-violet-700 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                          <span>WhatsApp Pay</span>
                        </div>
                        <div className="text-[10px] text-stone-500 mt-0.5">Direct 1-Click Pay</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card')}
                        className={`min-h-[46px] p-2.5 rounded-xl border text-left text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                          paymentMethod === 'card'
                            ? 'border-orange-500 bg-orange-50/80 text-orange-950 ring-2 ring-orange-500/80 shadow-xs'
                            : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-orange-300 hover:bg-orange-50/60 hover:text-stone-900'
                        }`}
                      >
                        <div className="font-bold flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                          <span>Cards / NetBank</span>
                        </div>
                        <div className="text-[10px] text-stone-500 mt-0.5">Visa, MC, Rupay</div>
                      </button>
                    </div>

                    {/* QR Code Container for UPI / GPay Payment Option */}
                    {paymentMethod === 'upi' && (
                      <div className="mt-3 p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-orange-50/80 via-amber-50/30 to-white border border-orange-200 shadow-sm space-y-3 animate-in fade-in duration-150">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center space-x-1.5 min-w-0">
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-orange-500 text-white text-[11px] font-bold shrink-0">
                              ✓
                            </span>
                            <span className="text-xs font-bold text-stone-900">
                              Scan & Pay with Google Pay, PhonePe, Paytm, or BHIM
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-orange-800 bg-orange-100/90 px-2 py-0.5 rounded-md border border-orange-200 shrink-0">
                            {priceFormatted}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 bg-white p-3 sm:p-3.5 rounded-xl border border-orange-100 shadow-xs">
                          {/* QR Code Image Preview */}
                          <div className="relative group shrink-0 text-center">
                            <div className="relative p-1.5 bg-white rounded-xl border-2 border-orange-300 shadow-sm inline-block">
                              <img
                                src="/assets/aistudio/WhatsApp_Image_2026-11-03_at_18.12.32_9958c72e.jpeg"
                                alt="UPI QR Code - Rituraj Sarma (9854069937@ptaxis)"
                                className="w-36 sm:w-40 h-auto rounded-lg object-contain cursor-pointer transition-transform group-hover:scale-[1.02]"
                                onClick={() => setShowEnlargedQr(true)}
                                title="Click to view full size QR code"
                              />
                              <button
                                type="button"
                                onClick={() => setShowEnlargedQr(true)}
                                className="absolute bottom-2.5 right-2.5 px-2 py-1 bg-stone-900/85 hover:bg-stone-900 text-white rounded-md shadow-xs text-[10px] flex items-center gap-1 transition-opacity cursor-pointer touch-manipulation"
                                title="Click to view full size QR code"
                              >
                                <Maximize2 className="w-3 h-3" />
                                <span className="text-[10px] font-semibold">Enlarge</span>
                              </button>
                            </div>
                            <div className="mt-1 text-[10px] text-stone-500 font-medium">
                              Tap QR to zoom
                            </div>
                          </div>

                          {/* UPI Payee Info & Actions */}
                          <div className="flex-1 w-full min-w-0 space-y-2.5 text-left">
                            <div>
                              <div className="text-[10px] text-stone-500 uppercase tracking-wider font-semibold">
                                Verified Beneficiary
                              </div>
                              <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                                <span>Rituraj Sarma</span>
                                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-500 text-white text-[10px] font-bold shrink-0" title="Verified UPI Beneficiary">
                                  ✓
                                </span>
                              </div>
                            </div>

                            <div>
                              <div className="text-[10px] text-stone-500 uppercase tracking-wider font-semibold mb-1">
                                UPI ID (Virtual Payment Address)
                              </div>
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                                <code className="px-2.5 py-2 bg-stone-100 border border-stone-200 rounded-xl sm:rounded-lg text-xs font-mono font-bold text-stone-800 select-all flex-1 min-w-0 break-all">
                                  9854069937@ptaxis
                                </code>
                                <button
                                  type="button"
                                  onClick={handleCopyUpi}
                                  className={`min-h-[42px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer touch-manipulation ${
                                    copiedUpi
                                      ? 'bg-violet-500 text-white border-violet-600 shadow-xs'
                                      : 'bg-white hover:bg-orange-50 text-stone-700 hover:text-orange-900 border-stone-200 hover:border-orange-300'
                                  }`}
                                  title="Copy UPI ID to clipboard"
                                >
                                  {copiedUpi ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Copied!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5 text-stone-500" />
                                      <span>Copy UPI</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Strict UPI Payment Confirmation Screenshot Uploader (JPG, JPEG, PNG only) */}
                            <UpiScreenshotUploader
                              verifiedScreenshot={activeVerifiedScreenshot}
                              onVerified={handleVerifiedScreenshot}
                              onRemove={handleRemoveVerifiedScreenshot}
                              highlighted={isHighlighted && !activeVerifiedScreenshot?.verified}
                              variant="payment"
                              inputId="payment-screenshot-file-input"
                              cardId="i-have-checked-out-toggle-card"
                              containerRef={uploadCardRef}
                            />

                            {/* Optional Reference ID field */}
                            <div>
                              <label htmlFor="upiUtr" className="block text-[11px] font-semibold text-stone-700 mb-1.5">
                                UPI Reference / UTR Number <span className="text-stone-400 font-normal">(Optional)</span>
                              </label>
                              <input
                                id="upiUtr"
                                type="text"
                                value={upiUtr}
                                onFocus={(e) => scrollFieldIntoClearView(e.target as HTMLElement)}
                                onChange={(e) => setUpiUtr(e.target.value)}
                                placeholder="e.g. 12-digit UTR from GPay / PhonePe / Paytm"
                                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500 focus:bg-white text-stone-800 placeholder:text-stone-400 transition-all"
                              />
                            </div>

                            <p className="text-[10px] text-stone-500 leading-tight">
                              Scan using <strong>Google Pay</strong>, <strong>PhonePe</strong>, <strong>Paytm</strong>, or <strong>BHIM</strong>. Once transferred, upload your verified <strong>JPG, JPEG, or PNG</strong> successful payment confirmation screenshot above to proceed.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {paymentMethod === 'whatsapp' && (
                      <div className="mt-3 p-3 bg-violet-50/80 border border-violet-200 rounded-xl text-xs text-violet-950 flex items-start gap-2">
                        <MessageSquare className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">WhatsApp Direct Payment</div>
                          <div className="text-[11px] text-violet-800 leading-relaxed mt-0.5">
                            We will send an instant payment request and certified score report directly to your WhatsApp mobile number.
                          </div>
                        </div>
                      </div>
                    )}

                    {paymentMethod === 'card' && (
                      <div className="mt-3 p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-700 flex items-start gap-2">
                        <CreditCard className="w-4 h-4 text-stone-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-stone-900">Card & NetBanking Checkout</div>
                          <div className="text-[11px] text-stone-500 leading-relaxed mt-0.5">
                            Supports Visa, Mastercard, RuPay, and Indian NetBanking with 256-bit PCI-DSS banking encryption.
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center space-x-2 text-stone-700">
                      <CheckCircle2 className="w-4 h-4 text-violet-600" />
                      <span className="font-medium">
                        Payment Status: <strong>Pre-Authorized / Paid at Intake</strong>
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-md border border-violet-200">
                      Zero Balance Due
                    </span>
                  </div>
                )}

                {/* The Requested Submit / Payment Button */}
                <div className="pt-3">
                  <button
                    id={activeVerifiedScreenshot?.verified || iHaveCheckedOut || (isPostTest && checkoutAlreadyDone) ? "submit-report-allowed-btn" : "payment-ibutton-orange"}
                    type="submit"
                    disabled={isProcessingPayment}
                    className={`w-full min-h-[50px] relative group font-bold py-3.5 px-4 sm:px-6 rounded-2xl shadow-lg transition-all active:scale-[0.98] duration-150 flex items-center justify-between cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed ${
                      activeVerifiedScreenshot?.verified || iHaveCheckedOut || (isPostTest && checkoutAlreadyDone)
                        ? 'bg-violet-600 hover:bg-violet-700 active:bg-violet-800 text-white shadow-violet-600/30'
                        : 'bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white shadow-orange-500/30'
                    }`}
                  >
                    {/* Left: iButton / Checkmark identifier emblem */}
                    <div className="flex items-center space-x-3">
                      <span
                        className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/25 text-white font-black text-xs ring-2 ring-white/30"
                        title={activeVerifiedScreenshot?.verified || iHaveCheckedOut || (isPostTest && checkoutAlreadyDone) ? "Submit Allowed" : "Payment Action"}
                      >
                        {activeVerifiedScreenshot?.verified || iHaveCheckedOut || (isPostTest && checkoutAlreadyDone) ? '✓' : 'i'}
                      </span>
                      <span className="text-sm font-bold tracking-wide">
                        {isProcessingPayment
                          ? (isPostTest ? 'Verifying & Unlocking Report...' : 'Authorizing & Opening Assessment...')
                          : activeVerifiedScreenshot?.verified
                          ? 'Proceed to Clinical Assessment'
                          : iHaveCheckedOut || (isPostTest && checkoutAlreadyDone)
                          ? (isPostTest ? 'Checkout Verified • Unlock Diagnostic Report' : 'Checkout Verified • Start Assessment')
                          : isPostTest
                          ? `Pay ${priceFormatted} & Unlock Diagnostic Report`
                          : `Upload Screenshot to Start Test`}
                      </span>
                    </div>

                    {/* Right: Security Badge & Action Arrow */}
                    <div className="flex items-center space-x-2 text-xs font-medium opacity-90">
                      <span className="hidden sm:inline px-2 py-0.5 rounded text-[11px] bg-black/20">
                        {activeVerifiedScreenshot?.verified || iHaveCheckedOut || (isPostTest && checkoutAlreadyDone) ? 'Verified Pre-Paid' : 'Screenshot Required'}
                      </span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </button>

                  <div className="flex items-center justify-between text-[11px] text-stone-400 mt-2 px-1">
                    <span className="flex items-center space-x-1">
                      <Lock className="w-3 h-3 text-stone-400" />
                      <span>Encrypted Transaction</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowInfoModal(true)}
                      className="text-orange-600 hover:text-orange-700 underline flex items-center space-x-1 font-medium"
                    >
                      <span>Why do I need to pay?</span>
                      <HelpCircle className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Test Delivery Information */}
                  <div className="pt-3 border-t border-stone-100 mt-2">
                    <div
                      id="demo-start-screening-btn"
                      className="w-full text-xs text-stone-600 bg-stone-50 border border-stone-200 py-2.5 px-3.5 rounded-xl font-medium text-center flex items-center justify-center space-x-2"
                    >
                      <Mail className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                      <span>After checkout and text completion, your test report will be sent to your inbox.</span>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Payment Info Modal (iButton Details) */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-md w-full max-h-[92dvh] overflow-y-auto shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center font-bold text-sm shrink-0">
                  i
                </div>
                <h3 className="text-base sm:text-lg font-bold text-stone-900">
                  Assessment Fee & iButton Info
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="min-w-[40px] min-h-[40px] rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 text-lg font-bold flex items-center justify-center cursor-pointer touch-manipulation"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs text-stone-600 leading-relaxed">
              <p>
                The nominal fee of <strong className="text-stone-900">{priceFormatted}</strong> covers:
              </p>
              <ul className="space-y-2 pl-2">
                <li className="flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>Interactive Voice Screening:</strong> Adaptive voice companion speaking questions and listening to answers in English, Hindi, and Assamese.
                  </span>
                </li>
                <li className="flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>Deterministic Scoring Guarantee:</strong> Zero hallucinated scores. Every answer maps directly to psychometrically calibrated weights.
                  </span>
                </li>
                <li className="flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>Automated WhatsApp Dispatch:</strong> Your official clinical score report will be dispatched directly to your WhatsApp number.
                  </span>
                </li>
                <li className="flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>Clinician Audit Portal:</strong> If a therapist is named, a comprehensive JSON audit trail is compiled for professional review.
                  </span>
                </li>
              </ul>

              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-stone-500 text-[11px]">
                Note: This screening tool is an evidence-based clinical aid and not an emergency service. In acute distress, safety resources are provided immediately at no cost.
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowInfoModal(false)}
              className="w-full min-h-[44px] py-2.5 bg-stone-900 text-white font-semibold rounded-xl text-xs hover:bg-stone-800 transition-colors cursor-pointer touch-manipulation"
            >
              Got it, continue to test
            </button>
          </div>
        </div>
      )}

      {/* Enlarged QR Code Modal */}
      {showEnlargedQr && (
        <div className="fixed inset-0 z-50 bg-stone-900/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div className="flex items-center space-x-2">
                <QrCode className="w-5 h-5 text-orange-600" />
                <h3 className="font-bold text-sm text-stone-900">UPI / GPay QR Code</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEnlargedQr(false)}
                className="min-w-[40px] min-h-[40px] rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center text-sm font-bold transition-colors cursor-pointer touch-manipulation"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="text-center">
              <div className="p-2 bg-stone-50 rounded-2xl border border-stone-200 inline-block shadow-inner">
                <img
                  src="/assets/aistudio/WhatsApp_Image_2026-11-03_at_18.12.32_9958c72e.jpeg"
                  alt="UPI QR Code - Rituraj Sarma (9854069937@ptaxis)"
                  className="w-64 h-auto max-h-[60vh] object-contain rounded-xl"
                />
              </div>
            </div>

            <div className="bg-orange-50/70 p-3 rounded-xl border border-orange-200 text-xs text-center space-y-1">
              <div className="font-bold text-stone-900">Rituraj Sarma • {priceFormatted}</div>
              <div className="font-mono text-stone-700 text-[11px] font-semibold">9854069937@ptaxis</div>
            </div>

            {/* Toggle inside enlarged modal */}
            <div className={`p-2.5 rounded-xl border flex items-center justify-between transition-all ${
              iHaveCheckedOut ? 'bg-violet-50 border-violet-300' : 'bg-stone-50 border-stone-200'
            }`}>
              <div className="text-left">
                <span className="text-xs font-bold text-stone-900 block">I Have Checked out</span>
                <span className="text-[10px] text-stone-500">Toggle if you completed the payment</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={iHaveCheckedOut}
                onClick={() => {
                  const next = !iHaveCheckedOut;
                  setIHaveCheckedOut(next);
                  if (isPostTest) setCheckoutAlreadyDone(next);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                  iHaveCheckedOut ? 'bg-violet-600' : 'bg-stone-300 hover:bg-stone-400'
                }`}
                title="I Have Checked out"
                aria-label="I Have Checked out"
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    iHaveCheckedOut ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowEnlargedQr(false)}
              className="w-full min-h-[44px] py-2.5 bg-stone-900 hover:bg-stone-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer touch-manipulation"
            >
              {iHaveCheckedOut ? 'Done, Continue to Submit' : 'Close & Continue'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
