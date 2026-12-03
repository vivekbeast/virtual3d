import React from 'react';
import { ImagePlus, Palette, SlidersHorizontal, Type } from 'lucide-react';
import { useConfiguratorStore, type SidebarToolTab } from '../../store/useConfiguratorStore';

const TOOLS: Array<{
  id: SidebarToolTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'variants', label: 'Options', icon: SlidersHorizontal },
  { id: 'background', label: 'Colors', icon: Palette },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'uploads', label: 'Uploads', icon: ImagePlus },
];

export const ToolRail: React.FC = () => {
  const { activeTool, drawerOpen, setActiveTool, setDrawerOpen } = useConfiguratorStore();

  return (
    <aside className="flex w-16 shrink-0 flex-col items-center gap-2 border-r border-slate-200 bg-white py-3 z-20">
      {TOOLS.map((tool) => {
        const Icon = tool.icon;
        const active = drawerOpen && activeTool === tool.id;
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => {
              if (activeTool === tool.id && drawerOpen) {
                setDrawerOpen(false);
              } else {
                setActiveTool(tool.id);
              }
            }}
            className={`group flex w-13 flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-medium transition ${
              active
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon
              className={`h-5 w-5 transition ${
                active ? 'text-amber-400' : 'text-slate-500 group-hover:text-slate-900'
              }`}
            />
            <span>{tool.label}</span>
          </button>
        );
      })}
    </aside>
  );
};
