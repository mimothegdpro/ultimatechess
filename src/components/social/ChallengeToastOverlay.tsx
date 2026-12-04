import React from 'react';
import { Check, Swords, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getVariantMeta } from '../../utils/variants';

export const ChallengeToastOverlay: React.FC = () => {
  const { pendingIncomingChallenges, respondDirectChallenge } = useAuth();

  if (pendingIncomingChallenges.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-[min(92vw,340px)] flex-col gap-2">
      {pendingIncomingChallenges.map((invite) => {
        const variant = getVariantMeta(invite.variant || 'standard');
        const tcDisplay = invite.timeControlId.replace('_', '+');
        return (
          <div
            key={invite.id}
            className="rounded-2xl border border-[#81B64C]/50 bg-[#131822]/95 p-3.5 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#81B64C]/40 bg-[#81B64C]/15 text-[#A7DF6E]">
                <Swords className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-zinc-100 truncate">
                  {invite.fromClanTag ? `[${invite.fromClanTag}] ` : ''}
                  {invite.fromUsername} ({invite.fromRating})
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-400">
                  Challenges you to <span className="font-semibold text-emerald-300">{variant.shortLabel}</span> •{' '}
                  <span className="font-mono text-zinc-200">{tcDisplay}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => respondDirectChallenge(invite.id, true)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#81B64C] py-1.5 text-xs font-bold text-[#0C0D10] hover:bg-[#95CC5C]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Accept</span>
              </button>
              <button
                type="button"
                onClick={() => respondDirectChallenge(invite.id, false)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
                <span>Decline</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
