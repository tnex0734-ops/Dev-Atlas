import React, { useMemo, useState } from 'react';
import { LayoutGrid, Search, ArrowUpRight, Layers } from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { isSectionAllowedForRole, ROUTE_REGISTRY } from '../../services/routeRegistry';

export const AllCapabilitiesView: React.FC = () => {
  const { setActiveSection, activeRole } = useProject();
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');

  const visibleRegistry = useMemo(
    () => ROUTE_REGISTRY.filter((entry) => isSectionAllowedForRole(activeRole, entry.id)),
    [activeRole]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    visibleRegistry.forEach((r) => set.add(r.domainCategory));
    return ['all', ...Array.from(set)];
  }, [visibleRegistry]);

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleRegistry.filter((entry) => {
      if (groupFilter !== 'all' && entry.domainCategory !== groupFilter) return false;
      if (!q) return true;
      return `${entry.label} ${entry.description} ${entry.domainCategory} ${entry.group} ${entry.keywords}`
        .toLowerCase()
        .includes(q);
    });
  }, [visibleRegistry, searchQuery, groupFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filteredRoutes>();
    for (const r of filteredRoutes) {
      if (!map.has(r.domainCategory)) map.set(r.domainCategory, []);
      map.get(r.domainCategory)!.push(r);
    }
    return Array.from(map.entries());
  }, [filteredRoutes]);

  return (
    <div className="space-y-6 animate-fade-in">
      <header className="border-b border-[#E4DDD2] pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="h-5 w-5 text-[#C2410C]" />
            <h1 className="type-page-title text-[#18181b]">
              All Capabilities
            </h1>
          </div>
          <p className="mt-1 text-sm text-[#3f3f46]">
            Every DevAtlas capability, primary destination, and preserved legacy view ({ROUTE_REGISTRY.length} total routes) in one searchable index.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveSection('overview')}
          className="btn-secondary-dark text-xs self-start sm:self-auto"
        >
          <Layers className="h-3.5 w-3.5 text-[#C2410C]" />
          <span>Return to Home ({activeRole.toUpperCase()} lens)</span>
        </button>
      </header>

      {/* Search & Category Filter */}
      <div className="rounded-xl border border-[#E4DDD2] bg-white p-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#52525b]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search all capabilities, legacy pages, or workflows..."
            aria-label="Search all capabilities"
            className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] pl-9 pr-3 py-2 text-sm text-[#18181b] placeholder-[#52525b] focus:border-[#FF6039] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setGroupFilter(cat)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                groupFilter === cat
                  ? 'bg-[#18181b] text-white border-[#18181b]'
                  : 'bg-[#FAF7F2] text-[#3f3f46] border-[#E4DDD2] hover:border-[#18181b]/40'
              }`}
            >
              {cat === 'all' ? `All Categories (${ROUTE_REGISTRY.length})` : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Directory */}
      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-10 text-center text-sm text-[#52525b]">
          No capabilities matched "{searchQuery}".
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([category, items]) => (
            <section key={category} className="space-y-2.5">
              <h2 className="type-label text-xs font-mono font-semibold uppercase text-[#52525b] px-1">
                {category} ({items.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className="group text-left rounded-xl border border-[#E4DDD2] bg-white p-4 hover:border-[#FF6039] transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#18181b] group-hover:text-[#C2410C]">
                          {item.label}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#52525b] group-hover:text-[#C2410C] shrink-0" />
                      </div>
                      <p className="text-xs text-[#52525b] leading-relaxed">{item.description}</p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#f3efe8] text-[10px] font-mono text-[#52525b]">
                      <span>route: {item.id}</span>
                      {item.isPrimaryDestination ? (
                        <span className="font-bold text-[#C2410C]">Primary</span>
                      ) : item.consolidatedInto ? (
                        <span>In {item.group}</span>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
