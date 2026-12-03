import React from 'react';
import { X } from 'lucide-react';
import { useConfiguratorStore } from '../../store/useConfiguratorStore';
import { BackgroundPanel } from './BackgroundPanel';
import { TextPanel } from './TextPanel';
import { UploadsPanel } from './UploadsPanel';
import { VariantsPanel } from './VariantsPanel';

const TITLES = {
  variants: 'OPTIONS & PRICING',
  background: 'BACKGROUND CONFIGURATION',
  text: 'TEXT CONFIGURATION',
  uploads: 'UPLOADS CONFIGURATION',
};

export const ConfigDrawer: React.FC = () => {
  const { activeTool, drawerOpen, setDrawerOpen } = useConfiguratorStore();

  if (!drawerOpen) return null;

  return (
    <aside className="z-20 flex w-full max-w-[330px] shrink-0 flex-col border-r border-slate-200 bg-white shadow-sm max-md:fixed max-md:inset-y-14 max-md:left-16 max-md:z-40 max-md:shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-xs font-extrabold tracking-wider text-slate-800">
          {TITLES[activeTool]}
        </h2>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Collapse configuration drawer"
          className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeTool === 'variants' && <VariantsPanel />}
        {activeTool === 'background' && <BackgroundPanel />}
        {activeTool === 'text' && <TextPanel />}
        {activeTool === 'uploads' && <UploadsPanel />}
      </div>
    </aside>
  );
};
