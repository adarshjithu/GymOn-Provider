import { Info } from 'lucide-react';

export function InfoBanner() {
  return (
    <div className="bg-[#01E3E5]/10 border border-[#01E3E5]/25 rounded-2xl p-4 flex items-center space-x-3 text-xs text-slate-800 font-medium">
      <div className="h-8 w-8 rounded-full bg-[#01E3E5]/20 text-[#007678] flex items-center justify-center shrink-0">
        <Info className="h-4 w-4" />
      </div>
      <span>Keep your gym information updated to get more customers.</span>
    </div>
  );
}
