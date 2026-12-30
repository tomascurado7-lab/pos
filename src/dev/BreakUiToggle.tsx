import React from 'react';
import { BREAK_UI_MODES, type BreakUiMode } from './breakUiFixtures';

interface BreakUiToggleProps {
  mode: BreakUiMode;
  onChange: (mode: BreakUiMode) => void;
}

export const BreakUiToggle: React.FC<BreakUiToggleProps> = ({ mode, onChange }) => {
  return (
    <div
      role="region"
      aria-label="Seletor de dados de teste (apenas desenvolvimento)"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[70] max-w-[calc(100vw-16px)] overflow-x-auto no-print font-sans"
    >
      <div className="inline-flex items-center gap-0.5 rounded-full bg-neutral-200/95 p-1 shadow-md border border-neutral-300 backdrop-blur-sm">
        {BREAK_UI_MODES.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-pressed={active}
              className={`px-2.5 py-1 rounded-full text-[11px] leading-none font-medium whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
