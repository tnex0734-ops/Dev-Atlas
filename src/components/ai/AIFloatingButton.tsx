import React from 'react';
import { useAI } from '../../context/AIContext';
import { useProject } from '../../context/ProjectContext';
import { getRoleAIConfig } from '../../data/roleAIConfigs';

export const AIFloatingButton: React.FC = () => {
  const { openStudio, state } = useAI();
  const { activeRole } = useProject();

  const role = activeRole === 'memory' ? 'all' : activeRole;

  if (state.isOpen) return null;

  return (
    <button
      onClick={() => openStudio(role)}
      className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-[max(1.5rem,env(safe-area-inset-right))] z-40 flex items-center gap-2.5 rounded-full bg-[#FF6039] px-5 py-3 text-[#161616] shadow-[0_4px_24px_rgba(255,96,57,0.32)] hover:bg-[#E54D26] hover:shadow-[0_6px_30px_rgba(255,96,57,0.42)] active:scale-[0.98] transition-all duration-200 group touch-target cursor-pointer"
      aria-label="Ask DevAtlas contextual assistant"
      title="Ask DevAtlas (contextual AI)"
    >
      <span className="relative flex items-center justify-center">
        <img
          src="/dev-ai.webp"
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          className="w-5 h-5 object-contain transition-transform duration-200 group-hover:scale-110"
          style={{ width: 22, height: 22, maxWidth: 22, maxHeight: 22 }}
        />
        <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#161616]" />
      </span>
      <span className="type-button text-sm font-semibold">
        Ask DevAtlas
      </span>
    </button>
  );
};
