import { useState, useEffect, useMemo, useRef } from 'react';
import universityService from '../../services/universityService';
import sectionService from '../../services/sectionService';
import {
  Building2,
  Layers,
  Search,
  X,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';

/**
 * Reusable University-First Cascading Multi-Selector.
 *
 * - Always displays a searchable, scrollable active university list (scoped by backend role).
 * - Supports Select All / Clear All for universities, search by name or code, and keyboard navigation.
 * - Does NOT display sections until at least one university is selected.
 * - Dynamically fetches sections via GET /api/sections?universityId=:id&status=active per selected university.
 * - Maintains completely independent search, loading, empty, and selection state per university.
 * - Removing a university immediately clears all of its associated section assignments
 *   (including pre-populated sections when editing an existing Success Coach or Manager).
 */
export default function UniversitySectionSelector({
  selectedUniversities = [],
  selectedSections = [],
  initialSectionUniversityMap = {},
  initialUniversities = [],
  onChange,
  sectionOptionalHint = '',
  disabled = false,
}) {
  const [universities, setUniversities] = useState([]);
  const [loadingUnis, setLoadingUnis] = useState(true);
  const [uniError, setUniError] = useState('');
  const [uniSearch, setUniSearch] = useState('');

  // Per-university loaded sections & loading/error/search states
  const [sectionsByUni, setSectionsByUni] = useState({});
  const [loadingByUni, setLoadingByUni] = useState({});
  const [errorByUni, setErrorByUni] = useState({});
  const [searchByUni, setSearchByUni] = useState({});

  const requestedUnisRef = useRef(new Set());
  // Tracks sectionId -> universityId across both initial edit payload & dynamically fetched sections
  const sectionToUniRef = useRef(new Map());

  // Sync any initial edit mapping so removing a university before sections finish loading still clears its sections
  useEffect(() => {
    Object.entries(initialSectionUniversityMap || {}).forEach(([secId, uniId]) => {
      if (secId && uniId) sectionToUniRef.current.set(String(secId), String(uniId));
    });
  }, [initialSectionUniversityMap]);

  // 1. Load active universities available to current user
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoadingUnis(true);
        const res = await universityService.getUniversities({ status: 'active' });
        if (active) {
          setUniversities(res.data || []);
          setUniError('');
        }
      } catch (err) {
        if (active) {
          setUniError(err.response?.data?.message || 'Failed to load universities');
        }
      } finally {
        if (active) setLoadingUnis(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  // 2. Dynamically load sections for each selected university
  useEffect(() => {
    selectedUniversities.forEach((uniId) => {
      if (requestedUnisRef.current.has(uniId)) return;
      requestedUnisRef.current.add(uniId);

      setLoadingByUni((prev) => ({ ...prev, [uniId]: true }));
      setErrorByUni((prev) => ({ ...prev, [uniId]: '' }));

      sectionService
        .getSections({ universityId: uniId, status: 'active' })
        .then((res) => {
          const secs = res.data || [];
          secs.forEach((s) => {
            sectionToUniRef.current.set(String(s._id), String(uniId));
          });
          setSectionsByUni((prev) => ({ ...prev, [uniId]: secs }));
        })
        .catch((err) => {
          requestedUnisRef.current.delete(uniId);
          setErrorByUni((prev) => ({
            ...prev,
            [uniId]: err.response?.data?.message || 'Failed to load sections',
          }));
          setSectionsByUni((prev) => ({ ...prev, [uniId]: [] }));
        })
        .finally(() => {
          setLoadingByUni((prev) => ({ ...prev, [uniId]: false }));
        });
    });
  }, [selectedUniversities]);

  const uniMap = useMemo(() => {
    const map = new Map();
    (initialUniversities || []).forEach((u) => {
      if (u && u._id) map.set(u._id, u);
    });
    universities.forEach((u) => map.set(u._id, u));
    return map;
  }, [universities, initialUniversities]);

  const filteredUniversities = useMemo(() => {
    const q = uniSearch.trim().toLowerCase();
    if (!q) return universities;
    return universities.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.code || '').toLowerCase().includes(q)
    );
  }, [universities, uniSearch]);

  const emitChange = (nextUnis, nextSecs) => {
    onChange?.({
      assignedUniversities: [...new Set(nextUnis)],
      assignedSections: [...new Set(nextSecs)],
    });
  };

  const toggleUniversity = (uniId) => {
    if (disabled) return;
    if (selectedUniversities.includes(uniId)) {
      removeUniversity(uniId);
    } else {
      emitChange([...selectedUniversities, uniId], selectedSections);
    }
  };

  const removeUniversity = (uniId) => {
    if (disabled) return;
    const targetUniStr = String(uniId);
    const nextUnis = selectedUniversities.filter((id) => String(id) !== targetUniStr);
    const loadedUniSecSet = new Set((sectionsByUni[uniId] || []).map((s) => String(s._id)));

    const nextSecs = selectedSections.filter((sId) => {
      const sKey = String(sId);
      if (loadedUniSecSet.has(sKey)) return false;
      const mappedUni = sectionToUniRef.current.get(sKey);
      if (mappedUni && mappedUni === targetUniStr) return false;
      return true;
    });

    emitChange(nextUnis, nextSecs);
  };

  const selectAllFilteredUniversities = () => {
    if (disabled || filteredUniversities.length === 0) return;
    const ids = filteredUniversities.map((u) => u._id);
    emitChange([...selectedUniversities, ...ids], selectedSections);
  };

  const clearAllUniversities = () => {
    if (disabled) return;
    emitChange([], []);
  };

  const toggleSection = (secId, uniId) => {
    if (disabled) return;
    sectionToUniRef.current.set(String(secId), String(uniId));
    if (selectedSections.includes(secId)) {
      emitChange(
        selectedUniversities,
        selectedSections.filter((id) => id !== secId)
      );
    } else {
      emitChange(selectedUniversities, [...selectedSections, secId]);
    }
  };

  const selectAllSectionsForUni = (uniId, visibleSections) => {
    if (disabled) return;
    const secIds = visibleSections.map((s) => {
      sectionToUniRef.current.set(String(s._id), String(uniId));
      return s._id;
    });
    emitChange(selectedUniversities, [...selectedSections, ...secIds]);
  };

  const clearSectionsForUni = (uniId) => {
    if (disabled) return;
    const targetUniStr = String(uniId);
    const uniSecSet = new Set((sectionsByUni[uniId] || []).map((s) => String(s._id)));
    emitChange(
      selectedUniversities,
      selectedSections.filter((id) => {
        const sKey = String(id);
        if (uniSecSet.has(sKey)) return false;
        return sectionToUniRef.current.get(sKey) !== targetUniStr;
      })
    );
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && filteredUniversities.length === 1) {
      e.preventDefault();
      toggleUniversity(filteredUniversities[0]._id);
    }
  };

  return (
    <div className="space-y-5">
      {/* FIRST: Searchable, Scrollable University Selection List */}
      <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 bg-brand-50/70 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-brand-700 shrink-0" />
            <span className="text-xs font-bold text-brand-900">
              1. Select Universities
            </span>
            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-800">
              {selectedUniversities.length}/{universities.length} selected
            </span>
          </div>

          {!disabled && universities.length > 0 && (
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={selectAllFilteredUniversities}
                className="font-semibold text-brand-700 hover:underline cursor-pointer"
              >
                Select all{uniSearch.trim() ? ' matching' : ''}
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={clearAllUniversities}
                className="font-medium text-slate-500 hover:text-red-600 cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}
        </div>

        <div className="p-3 space-y-3">
          {uniError && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{uniError}</span>
            </div>
          )}

          {/* University Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              disabled={disabled || loadingUnis}
              value={uniSearch}
              onChange={(e) => setUniSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search university name or code..."
              aria-label="Search university name or code"
              className="w-full rounded-lg border border-brand-200 bg-slate-50/60 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:bg-white focus:outline-none"
            />
            {uniSearch && (
              <button
                type="button"
                onClick={() => setUniSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear university search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Scrollable University Checklist */}
          {loadingUnis ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-brand-700" />
              <span>Loading active universities...</span>
            </div>
          ) : filteredUniversities.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              {universities.length === 0
                ? 'No active universities are available within your scope.'
                : 'No universities match your search.'}
            </p>
          ) : (
            <div
              role="group"
              aria-label="Available universities"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1"
            >
              {filteredUniversities.map((u) => {
                const isSelected = selectedUniversities.includes(u._id);
                return (
                  <label
                    key={u._id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-brand-700 ${
                      isSelected
                        ? 'border-brand-700 bg-brand-50 text-brand-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={isSelected}
                        onChange={() => toggleUniversity(u._id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700 focus:ring-brand-600 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{u.name}</p>
                        <p className="text-[10px] font-mono text-slate-500 truncate">
                          {u.code}{u.location ? ` • ${u.location}` : ''}
                        </p>
                      </div>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 text-brand-700 shrink-0" />}
                  </label>
                );
              })}
            </div>
          )}

          {/* Selected University Chips */}
          {selectedUniversities.length > 0 && (
            <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                Selected:
              </span>
              {selectedUniversities.map((uniId) => {
                const uni = uniMap.get(uniId);
                return (
                  <span
                    key={uniId}
                    className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 pl-2.5 pr-1.5 py-0.5 text-[11px] font-semibold text-brand-900"
                  >
                    <Building2 className="h-3 w-3 text-brand-700" />
                    <span>{uni ? `${uni.name} (${uni.code})` : 'Selected University'}</span>
                    {!disabled && (
                      <button
                        type="button"
                        onClick={() => removeUniversity(uniId)}
                        className="rounded-full p-0.5 text-slate-500 hover:bg-brand-200 hover:text-brand-900 cursor-pointer"
                        aria-label={`Remove ${uni?.name || 'university'}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* SECOND: Independent Per-University Cascading Section Groups */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-brand-700" />
            <span className="text-xs font-bold text-brand-900">
              2. Assign Sections by Selected University
            </span>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
            {selectedSections.length} section{selectedSections.length === 1 ? '' : 's'} assigned
          </span>
        </div>

        {sectionOptionalHint && (
          <p className="text-[11px] text-slate-500">{sectionOptionalHint}</p>
        )}

        {selectedUniversities.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
            <Layers className="mx-auto h-6 w-6 text-slate-300 mb-1.5" />
            <p className="text-xs font-medium text-slate-600">
              Select one or more universities above to dynamically load their sections
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Sections are strictly grouped per university so assignments never mix.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {selectedUniversities.map((uniId) => {
              const uni = uniMap.get(uniId);
              const uniSections = sectionsByUni[uniId] || [];
              const isLoading = loadingByUni[uniId];
              const uniErr = errorByUni[uniId];
              const q = (searchByUni[uniId] || '').trim().toLowerCase();
              const filteredSecs = q
                ? uniSections.filter(
                    (s) =>
                      (s.name || '').toLowerCase().includes(q) ||
                      (s.code || '').toLowerCase().includes(q) ||
                      (s.semester || '').toLowerCase().includes(q)
                  )
                : uniSections;
              const selectedCountForUni = uniSections.filter((s) =>
                selectedSections.includes(s._id)
              ).length;

              return (
                <div
                  key={uniId}
                  className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 bg-brand-50/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="h-4 w-4 text-brand-700 shrink-0" />
                      <span className="text-xs font-bold text-brand-900 truncate">
                        {uni?.name || 'University'}
                      </span>
                      {uni?.code && (
                        <span className="rounded bg-white border border-brand-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand-700">
                          {uni.code}
                        </span>
                      )}
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        {selectedCountForUni}/{uniSections.length} selected
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {!disabled && uniSections.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => selectAllSectionsForUni(uniId, filteredSecs)}
                            className="text-[11px] font-semibold text-brand-700 hover:underline cursor-pointer"
                          >
                            Select all{q ? ' matching' : ''}
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => clearSectionsForUni(uniId)}
                            className="text-[11px] font-medium text-slate-500 hover:text-red-600 cursor-pointer"
                          >
                            Clear
                          </button>
                        </>
                      )}
                      {!disabled && (
                        <button
                          type="button"
                          onClick={() => removeUniversity(uniId)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          title="Remove university and clear its sections"
                          aria-label={`Remove ${uni?.name || 'university'} and its sections`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-3 space-y-2.5">
                    {/* Independent Section Search */}
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={searchByUni[uniId] || ''}
                        onChange={(e) =>
                          setSearchByUni((prev) => ({ ...prev, [uniId]: e.target.value }))
                        }
                        placeholder={`Search sections in ${uni?.code || uni?.name || 'this university'}...`}
                        aria-label={`Search sections in ${uni?.name || 'university'}`}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-1.5 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:bg-white focus:outline-none"
                      />
                      {searchByUni[uniId] && (
                        <button
                          type="button"
                          onClick={() => setSearchByUni((prev) => ({ ...prev, [uniId]: '' }))}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                          aria-label="Clear section search"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isLoading ? (
                      <div className="flex items-center justify-center gap-2 py-5 text-xs text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin text-brand-700" />
                        <span>Loading sections for {uni?.code || 'university'}...</span>
                      </div>
                    ) : uniErr ? (
                      <p className="py-3 text-center text-xs text-red-600">{uniErr}</p>
                    ) : filteredSecs.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        {uniSections.length === 0
                          ? `No active sections found for ${uni?.name || 'this university'}.`
                          : 'No sections match your search.'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                        {filteredSecs.map((sec) => {
                          const checked = selectedSections.includes(sec._id);
                          return (
                            <label
                              key={sec._id}
                              className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-brand-700 ${
                                checked
                                  ? 'border-brand-700 bg-brand-50 text-brand-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                            >
                              <input
                                type="checkbox"
                                disabled={disabled}
                                checked={checked}
                                onChange={() => toggleSection(sec._id, uniId)}
                                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold truncate">{sec.name}</p>
                                <p className="text-[10px] text-slate-500 truncate">
                                  {sec.code} &bull; {sec.semester}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
