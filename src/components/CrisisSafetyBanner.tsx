import React, { useState } from 'react';
import { Phone, HeartHandshake, Shield, X, Volume2 } from 'lucide-react';
import { VoiceService } from '../services/voiceService';

interface CrisisSafetyBannerProps {
  onAcknowledgeSafety: () => void;
  lang: 'en' | 'hi' | 'as';
}

export const CrisisSafetyBanner: React.FC<CrisisSafetyBannerProps> = ({
  onAcknowledgeSafety,
  lang,
}) => {
  const [inImmediateDanger, setInImmediateDanger] = useState<boolean | null>(null);

  const speakCrisisProtocol = async (isDanger: boolean) => {
    VoiceService.cancel();
    if (isDanger) {
      const msg =
        lang === 'hi'
          ? 'कृपया किसी दूसरे व्यक्ति के साथ रहें। कृपया अभी तुरंत मदद लें। आप अपनी स्थानीय आपातकालीन सेवा से संपर्क कर सकते हैं या किसी भरोसेमंद व्यक्ति को अपने साथ रहने के लिए कह सकते हैं।'
          : lang === 'as'
          ? 'অনুগ্ৰহ কৰি কোনো এজন ব্যক্তিৰ লগত থাকক। অনতিপলমে সহায় বিচাৰক। আপোনাৰ জৰুৰীকালীন সেৱাত যোগাযোগ কৰক বা বিশ্বস্ত কাৰোবাক লগত থাকিবলৈ কওক।'
          : 'Please stay with another person. Please get immediate help now. You can contact your local emergency service, go to the nearest emergency department, or ask someone you trust to stay with you.';
      await VoiceService.speak(msg, { speed: 'slow', lang, pitch: 0.95 });
    } else {
      const msg =
        lang === 'hi'
          ? 'मुझे बताने के लिए धन्यवाद। आपकी सुरक्षा बहुत जरूरी है। हम साथ में बात करना जारी रख सकते हैं।'
          : lang === 'as'
          ? 'মোক জনোৱাৰ বাবে ধন্যবাদ। আপোনাৰ সুৰক্ষা অতি প্ৰয়োজনীয়। আমি শান্তভাৱে আগবাঢ়িব পাৰোঁ।'
          : "Thank you for telling me. Your safety is important. We can continue gently whenever you are ready.";
      await VoiceService.speak(msg, { speed: 'slow', lang, pitch: 0.98 });
    }
  };

  const handleDangerResponse = (yes: boolean) => {
    setInImmediateDanger(yes);
    speakCrisisProtocol(yes);
  };

  return (
    <div className="bg-stone-900 text-stone-100 rounded-2xl p-4 sm:p-6 shadow-lg border border-stone-800 my-4 max-w-3xl mx-auto">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-purple-800 text-purple-200 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-white">
              Supportive Safety Check
            </h3>
            <p className="text-xs text-stone-400">
              Calm, reassuring care guidance (No sirens or panic)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAcknowledgeSafety}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer touch-manipulation shrink-0"
          title="Dismiss safety check"
          aria-label="Dismiss safety check"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="mt-4 p-4 rounded-xl bg-stone-800/80 border border-stone-700/80">
        <p className="text-sm font-medium text-stone-200 leading-relaxed">
          "I'm really glad you told me. Your safety is important."
        </p>
        <p className="text-sm font-semibold text-purple-300 mt-2">
          "Are you in immediate danger of hurting yourself right now?"
        </p>

        {inImmediateDanger === null ? (
          <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleDangerResponse(true)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer touch-manipulation"
            >
              Yes, I feel in immediate danger
            </button>
            <button
              type="button"
              onClick={() => handleDangerResponse(false)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-stone-700 hover:bg-stone-600 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer touch-manipulation"
            >
              No, I am safe right now
            </button>
          </div>
        ) : inImmediateDanger ? (
          <div className="mt-4 p-3.5 bg-rose-950/70 border border-rose-800/80 rounded-lg space-y-2">
            <p className="text-xs font-semibold text-rose-200">
              Immediate Care Recommended:
            </p>
            <p className="text-xs text-stone-300 leading-relaxed">
              Please stay with another person. Please get immediate help now. You can contact your local emergency service, go to the nearest emergency department, or ask someone you trust to stay with you.
            </p>
          </div>
        ) : (
          <div className="mt-4 p-3 bg-purple-950/60 border border-purple-800/80 rounded-lg">
            <p className="text-xs text-purple-200">
              Thank you for confirming you are safe right now. Let's continue at your own gentle pace.
            </p>
          </div>
        )}
      </div>

      {/* Lifeline Emergency Contact Numbers */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-stone-800 border border-stone-700 flex items-start space-x-3">
          <Phone className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold text-white">988 Suicide & Crisis Lifeline</p>
            <p className="text-stone-400 text-[11px]">Free, confidential 24/7 call or text (US & Canada)</p>
            <a href="tel:988" className="text-purple-400 font-bold underline mt-1 inline-block">
              Call or Text 988
            </a>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-stone-800 border border-stone-700 flex items-start space-x-3">
          <HeartHandshake className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold text-white">Tele-MANAS (India)</p>
            <p className="text-stone-400 text-[11px]">National 24/7 mental health helpline in multiple languages</p>
            <a href="tel:14416" className="text-purple-400 font-bold underline mt-1 inline-block">
              Call 14416 / 1800-891-4416
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
