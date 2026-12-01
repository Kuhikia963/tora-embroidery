import React, { useRef, useState, useEffect } from 'react';
import {
  FolderUp,
  Upload,
  Check,
  CheckCircle2,
  Trash2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { VerifiedUpiScreenshot } from '../types/clinical';
import { validateAndVerifyUpiScreenshot } from '../services/upiScreenshotValidator';

interface UpiScreenshotUploaderProps {
  verifiedScreenshot: VerifiedUpiScreenshot | null;
  onVerified: (verified: VerifiedUpiScreenshot) => void;
  onRemove: () => void;
  highlighted?: boolean;
  disabled?: boolean;
  variant?: 'intro' | 'payment';
  inputId?: string;
  cardId?: string;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

export const UpiScreenshotUploader: React.FC<UpiScreenshotUploaderProps> = ({
  verifiedScreenshot,
  onVerified,
  onRemove,
  highlighted = false,
  disabled = false,
  variant = 'payment',
  inputId = 'upi-payment-screenshot-input',
  cardId = 'upi-screenshot-upload-card',
  containerRef,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyingFileName, setVerifyingFileName] = useState('');
  const [rejectionError, setRejectionError] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const resetFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const processFile = async (file: File) => {
    if (disabled) return;

    // Cancel any previous in-flight verification request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setRejectionError(null);
    setIsVerifying(true);
    setVerifyingFileName(file.name);

    const outcome = await validateAndVerifyUpiScreenshot(file, controller.signal);

    // Ignore stale results if aborted in favor of a newer upload
    if (controller.signal.aborted) {
      return;
    }

    setIsVerifying(false);
    setVerifyingFileName('');
    resetFileInput();

    if (outcome.ok && outcome.verified) {
      setRejectionError(null);
      onVerified(outcome.verified);
    } else {
      setRejectionError({
        title: outcome.errorTitle || 'Invalid UPI Payment Screenshot',
        message:
          outcome.errorMessage ||
          'Please upload a genuine JPG, JPEG, or PNG screenshot showing a successful UPI payment confirmation.',
      });
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isVerifying) {
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (disabled || isVerifying) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleRemoveClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsVerifying(false);
    setRejectionError(null);
    resetFileInput();
    onRemove();
  };

  const isIntro = variant === 'intro';

  return (
    <div ref={containerRef} className="space-y-2.5 text-left">
      {/* Strictly JPG, JPEG, PNG only */}
      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        onChange={handleFileInputChange}
        className="hidden"
        disabled={disabled || isVerifying}
        aria-label="Upload successful UPI payment confirmation screenshot (JPG, JPEG, PNG only)"
      />

      {/* Highlighted required alert banner */}
      {highlighted && !verifiedScreenshot && !isVerifying && (
        <div className="p-3 rounded-xl bg-red-100 border-2 border-red-500 text-red-900 text-xs font-bold flex items-center gap-2.5 shadow-sm">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <div>
            <div className="font-bold text-red-950">Verified UPI Payment Screenshot Required</div>
            <div className="text-[11px] text-red-800 font-medium">
              Please upload a genuine JPG, JPEG, or PNG screenshot of your successful UPI payment confirmation below before starting the test.
            </div>
          </div>
        </div>
      )}

      {/* Main Upload / Verifying / Verified Card */}
      {isVerifying ? (
        <div
          id={cardId}
          className="p-4 rounded-xl border-2 border-purple-400 bg-purple-50/80 transition-all shadow-xs"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-purple-950">
                Verifying UPI Payment Screenshot...
              </div>
              <p className="text-[11px] text-purple-800 mt-0.5 truncate">
                Inspecting file format, signature, and successful UPI confirmation for{' '}
                <span className="font-semibold">{verifyingFileName}</span>
              </p>
            </div>
          </div>
        </div>
      ) : verifiedScreenshot ? (
        <div
          id={cardId}
          className="p-3.5 rounded-xl border-2 border-violet-500/80 bg-violet-50/80 ring-2 ring-violet-500/15 transition-all shadow-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <img
                  src={verifiedScreenshot.dataUrl}
                  alt="Verified UPI payment confirmation screenshot"
                  className="w-12 h-12 object-cover rounded-lg border border-violet-300 shadow-xs bg-white"
                />
                <span className="absolute -top-1.5 -right-1.5 bg-violet-600 text-white rounded-full p-0.5 shadow-xs">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="text-xs font-bold text-violet-950 truncate max-w-full sm:max-w-[230px]"
                    title={verifiedScreenshot.fileName}
                  >
                    {verifiedScreenshot.fileName}
                  </span>
                  <span className="bg-violet-200/90 text-violet-950 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 border border-violet-300 shrink-0">
                    <ShieldCheck className="w-3 h-3 text-violet-700" />
                    <span>Verified • {verifiedScreenshot.detectedApp}</span>
                  </span>
                </div>
                <p className="text-[11px] text-violet-800 font-medium mt-0.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-violet-600 shrink-0" />
                  <span>
                    Successful UPI confirmation verified
                    {verifiedScreenshot.fileSizeLabel ? ` • ${verifiedScreenshot.fileSizeLabel}` : ''}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 sm:flex-initial min-h-[42px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs sm:text-[11px] font-semibold text-violet-900 hover:text-violet-950 bg-white hover:bg-violet-100/70 border border-violet-300 rounded-xl sm:rounded-lg transition-colors cursor-pointer disabled:opacity-50 touch-manipulation text-center"
                title="Upload a different UPI screenshot"
              >
                Replace
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={handleRemoveClick}
                className="min-h-[42px] min-w-[42px] sm:min-h-[36px] sm:min-w-[36px] p-2 sm:p-1.5 flex items-center justify-center text-rose-600 hover:text-rose-700 bg-white/80 sm:bg-transparent hover:bg-rose-100 border border-rose-200 sm:border-transparent rounded-xl sm:rounded-lg transition-colors cursor-pointer disabled:opacity-50 touch-manipulation"
                title="Remove verified screenshot"
                aria-label="Remove verified payment screenshot"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          id={cardId}
          onClick={() => !disabled && fileInputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`relative p-4 rounded-xl transition-all cursor-pointer group select-none overflow-hidden touch-manipulation active:scale-[0.99] ${
            rejectionError
              ? 'border-2 border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20'
              : highlighted
              ? 'border-2 border-red-500 bg-red-50/90 shadow-md ring-2 ring-red-500/30'
              : isDraggingOver
              ? isIntro
                ? 'border-2 border-dashed border-purple-500 bg-purple-50/90 ring-2 ring-purple-500/20'
                : 'border-2 border-dashed border-orange-500 bg-orange-50/90 ring-2 ring-orange-500/20'
              : isIntro
              ? 'border-2 border-dashed border-stone-300 hover:border-purple-500 bg-stone-50/90 hover:bg-purple-50/40'
              : 'border-2 border-dashed border-stone-300 hover:border-orange-400 bg-stone-50/90 hover:bg-orange-50/50'
          }`}
          title="Click or drag & drop your successful UPI payment screenshot (JPG, JPEG, PNG only)"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors shadow-xs ${
                rejectionError || highlighted
                  ? 'bg-rose-100 text-rose-600'
                  : isIntro
                  ? 'bg-purple-100 group-hover:bg-purple-200 text-purple-700'
                  : 'bg-orange-100 group-hover:bg-orange-200 text-orange-600'
              }`}
            >
              <FolderUp className="w-5 h-5 group-hover:-translate-y-0.5 transition-transform" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-stone-900">
                  Upload Successful UPI Payment Screenshot
                </span>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-1 ${
                    highlighted || rejectionError
                      ? 'text-white bg-red-600 border-red-700'
                      : isIntro
                      ? 'text-purple-800 bg-purple-100 border-purple-200'
                      : 'text-orange-800 bg-orange-100 border-orange-200'
                  }`}
                >
                  <Upload className="w-2.5 h-2.5" />
                  <span>{highlighted ? 'Upload Required' : 'JPG / JPEG / PNG'}</span>
                </span>
              </div>

              <p className="text-[11px] text-stone-600 mt-1 leading-relaxed">
                Accepted: Genuine successful UPI confirmation screenshots from{' '}
                <strong>Google Pay, PhonePe, Paytm, BHIM</strong>, or banking UPI apps (<strong>.jpg, .jpeg, .png</strong> only, max 8 MB).
              </p>
              <p className="text-[10px] text-stone-500 mt-0.5">
                Strictly rejected: PDFs, Word/Excel/ZIP files, bank statements, transaction history lists, failed/pending payments, or unrelated images.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Strict Rejection Feedback */}
      {rejectionError && (
        <div
          id={`${cardId}-error`}
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-950 text-xs space-y-1 shadow-xs animate-in fade-in duration-150"
        >
          <div className="flex items-start gap-2">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-extrabold text-rose-900">{rejectionError.title}</div>
              <p className="text-rose-800 leading-relaxed font-medium">{rejectionError.message}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
