import React from 'react';
import {
  ShieldAlert,
  Lock,
  ArrowLeft,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThriveFlourishLogo } from './ThriveFlourishLogo';

interface AdminAccessRestrictedProps {
  onBackToPatientView: () => void;
  onOpenAuthModal: () => void;
}

export const AdminAccessRestricted: React.FC<AdminAccessRestrictedProps> = ({
  onBackToPatientView,
  onOpenAuthModal,
}) => {
  const { currentUser } = useAuth();

  return (
    <div className="max-w-2xl mx-auto my-8 p-6 sm:p-10 bg-white border border-stone-200 rounded-3xl shadow-sm text-center space-y-6">
      <div className="flex justify-center">
        <ThriveFlourishLogo className="h-10 sm:h-12 w-auto" variant="full" />
      </div>

      <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-800 mx-auto flex items-center justify-center">
        {currentUser ? (
          <ShieldAlert className="w-8 h-8 text-amber-600" />
        ) : (
          <Lock className="w-8 h-8 text-amber-600" />
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Admin CRM Access Restricted
        </h2>
        <p className="text-sm text-stone-600 max-w-lg mx-auto leading-relaxed">
          Patient assessment records, diagnostic scores, monthly reports, and clinical audit ledgers are protected under medical privacy protocols. Only Super Admin authorized administrators can sign in to view or export patient reports.
        </p>
      </div>

      {/* Super Admin Policy Notice */}
      <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl text-left space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
          <UserCheck className="w-4 h-4 text-purple-700" />
          <span>Super Admin Approval Required</span>
        </div>
        <p className="text-xs text-stone-600 leading-relaxed">
          Admin credentials alone do not grant dashboard access. All administrator login attempts require explicit server-verified approval from the designated Super Admin before accessing patient records, assessment responses, or Excel exports.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={onOpenAuthModal}
          className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-purple-800 hover:bg-purple-900 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2"
        >
          <Lock className="w-4 h-4" />
          <span>Sign In to Admin CRM</span>
        </button>

        <button
          type="button"
          onClick={onBackToPatientView}
          className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Patient View</span>
        </button>
      </div>
    </div>
  );
};
