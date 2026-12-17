import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { DiscrepancyItem, IdName, SharedSalaryIdGroup } from '../types';
import { PLANDAY_CONNECT_APP_ID } from '../services/plandayService';
import { normalizeText } from '../utils/excelUtils';

// --- SVG Icons (matching original design) ---
export const CheckIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
  </svg>
);

export const InfoIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

export const CopyIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
  </svg>
);

export const DownloadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);

export const AlertIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
  </svg>
);

export const CloudUploadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
  </svg>
);

export const ShieldPlusIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
  </svg>
);

export const ShieldMinusIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.618 5.984A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016zM9 12h6" />
  </svg>
);

export const BadgeIdIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0c0 .884-.5 1.5-1 1.5a1 1 0 01-1-1.5zm0 0c0 .884.5 1.5 1 1.5a1 1 0 001-1.5" />
  </svg>
);

export const UserGroupIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

export const MailIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

// --- Core Layout Components ---

export const PageHeader: React.FC = () => (
  <div className="text-center">
    <h1 className="text-4xl font-bold text-gray-900 flex items-center justify-center gap-3">
      Planday Bulk Access Level Updater
      <span className="bg-blue-500 text-white text-xs font-bold px-2 py-1 rounded-full align-middle">
        BETA
      </span>
    </h1>
    <p className="mt-2 text-lg text-gray-500">
      Assign or remove employee access levels in bulk from Excel files
    </p>
  </div>
);

export const Loader: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex items-center text-gray-500">
    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-blue-500" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
    <span>{text}</span>
  </div>
);

export const ProgressBar: React.FC<{
  percentage: number;
  current?: number;
  total?: number;
  label?: string;
}> = ({ percentage, current, total, label = 'Processing Updates...' }) => (
  <div className="w-full">
    <div className="flex justify-between mb-2 items-end">
      <span className="text-sm font-bold text-blue-900">{label}</span>
      {typeof current === 'number' && typeof total === 'number' && total > 0 && (
        <span className="text-xs font-medium text-blue-700 bg-blue-100 px-2 py-1 rounded-full">
          {current} / {total}
        </span>
      )}
    </div>
    <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
      <div
        className="bg-blue-600 h-3 rounded-full transition-all duration-300 ease-out"
        style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
      />
    </div>
  </div>
);

export const Stepper: React.FC<{
  current: number;
  steps: { title: string; subtitle: string }[];
  onStepClick: (index: number) => void;
}> = ({ current, steps, onStepClick }) => (
  <nav aria-label="Progress">
    <ol role="list" className="flex items-center">
      {steps.map((step, index) => {
        const isLastStep = index === steps.length - 1;
        const isCompleted = index < current || (index === current && isLastStep);
        const isCurrent = index === current;
        const canClick = index === 0;

        return (
          <li key={step.title} className={`relative ${index !== steps.length - 1 ? 'flex-1' : ''}`}>
            <div
              className={`flex items-center text-sm font-medium ${canClick ? 'cursor-pointer group' : ''}`}
              onClick={() => canClick && onStepClick(index)}
            >
              <span
                className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition-colors ${
                  isCompleted
                    ? 'bg-green-600 outline-none text-white'
                    : isCurrent
                    ? 'bg-blue-600 outline-none text-white'
                    : 'bg-gray-300 outline-none text-gray-600'
                } ${canClick ? 'group-hover:opacity-80' : ''}`}
              >
                {isCompleted ? <CheckIcon className="h-6 w-6" /> : <span>{index + 1}</span>}
              </span>
              <div className="ml-4 hidden md:block">
                <span
                  className={`block text-sm font-semibold ${
                    isCompleted ? 'text-green-600' : isCurrent ? 'text-blue-600' : 'text-gray-500'
                  }`}
                >
                  {step.title}
                </span>
                <span className="block text-sm text-gray-500">{step.subtitle}</span>
              </div>
            </div>
            {index !== steps.length - 1 && (
              <div
                className={`absolute top-5 left-10 -ml-px mt-px h-0.5 w-full ${
                  isCompleted ? 'bg-green-600' : 'bg-gray-300'
                }`}
                aria-hidden="true"
              />
            )}
          </li>
        );
      })}
    </ol>
  </nav>
);

export const TokenGuide: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(PLANDAY_CONNECT_APP_ID);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 flex flex-col justify-center">
      <h3 className="text-2xl font-bold mb-4 text-gray-900">How to get your refresh token</h3>
      <p className="text-gray-600 mb-6">
        Follow these steps to generate the necessary credentials from your Planday portal.
      </p>

      <ol className="list-decimal list-inside space-y-4 text-gray-700">
        <li>Log in to your Planday portal</li>
        <li>
          Go to <strong>Settings &rarr; API Access</strong>
        </li>
        <li>
          Click <span className="bg-blue-100 text-blue-800 px-1 rounded">"Connect APP"</span> and connect to app:
          <div className="mt-2 flex items-center justify-between bg-gray-100 p-3 rounded border border-gray-200 font-mono text-sm text-gray-800">
            <span className="break-all">{PLANDAY_CONNECT_APP_ID}</span>
            <button
              type="button"
              className="text-gray-500 hover:text-blue-600 ml-2 p-1 transition-colors flex items-center gap-1"
              onClick={handleCopy}
              title="Copy ID"
            >
              {copied ? (
                <span className="text-xs font-sans font-bold text-green-600">Copied!</span>
              ) : (
                <CopyIcon className="w-5 h-5" />
              )}
            </button>
          </div>
        </li>
        <li>Authorize the app when prompted</li>
        <li>
          Copy the <strong>"Token"</strong> value (this is your Refresh Token)
        </li>
      </ol>
    </div>
  );
};

export const AppInfoFooter: React.FC = () => (
  <footer className="py-8 text-center text-gray-400 text-xs mt-auto">
    <div className="flex justify-center items-center gap-1 mb-2 group relative">
      <span className="font-medium">App Info</span>
      <InfoIcon className="w-4 h-4 cursor-help text-gray-400 hover:text-gray-600" />

      <div className="absolute bottom-full mb-2 w-96 p-5 bg-gray-900 text-white text-left rounded-xl text-xs shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 left-1/2 -translate-x-1/2">
        <p className="leading-relaxed mb-4">
          <strong className="text-white block mb-1">Client-Side Processing &amp; Secure:</strong>
          This app is a React-based JavaScript web application that runs entirely in your browser.
          Your Excel files and employee data are processed locally in your browser and are never sent to any third-party servers;
          they are only transmitted directly to the official Planday Open API over a secure encrypted connection (HTTPS).
        </p>
        <a
          href="https://openapi.planday.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-300 hover:text-blue-200 underline block mb-4"
        >
          Planday Open API Documentation
        </a>
        <div className="pt-3 border-t border-gray-700 text-center text-gray-500">
          Access Level Updater <br /> Made with ❤️ by the Planday Community
        </div>
      </div>
    </div>
  </footer>
);

export const Checkbox: React.FC<{
  label: string;
  checked: boolean;
  onChange: (c: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-3 cursor-pointer p-2 hover:bg-gray-50 rounded transition">
    <input
      type="checkbox"
      className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500 bg-white border-gray-300"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span className="text-gray-700 font-medium">{label}</span>
  </label>
);

// --- SearchableSelect (matches original app behavior & styling) ---

export interface SelectOption {
  value: string;
  label: string;
}

export const SearchableSelect: React.FC<{
  options: SelectOption[];
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  matchStatus?: 'auto' | 'manual' | 'exact' | 'error' | 'none';
  disabled?: boolean;
  usePortal?: boolean;
  allowClear?: boolean;
}> = ({
  options,
  value,
  onChange,
  placeholder = '-- Select --',
  matchStatus = 'none',
  disabled = false,
  usePortal = true,
  allowClear = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node) &&
        (!menuRef.current || !menuRef.current.contains(event.target as Node))
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 10);

    const updatePos = () => {
      if (usePortal && wrapperRef.current) {
        const rect = wrapperRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        if (spaceBelow < 180 && spaceAbove > 200) {
          setMenuStyle({
            position: 'fixed',
            bottom: window.innerHeight - rect.top + 'px',
            left: rect.left + 'px',
            width: Math.max(rect.width, 220) + 'px',
            maxHeight: Math.min(280, spaceAbove - 20) + 'px',
            zIndex: 99999,
          });
        } else {
          setMenuStyle({
            position: 'fixed',
            top: rect.bottom + 2 + 'px',
            left: rect.left + 'px',
            width: Math.max(rect.width, 220) + 'px',
            maxHeight: Math.min(280, Math.max(150, spaceBelow - 20)) + 'px',
            zIndex: 99999,
          });
        }
      } else {
        setMenuStyle({
          position: 'absolute',
          top: '100%',
          left: 0,
          width: '100%',
          maxHeight: '280px',
          zIndex: 99999,
          marginTop: '4px',
        });
      }
    };

    updatePos();
    if (usePortal) {
      window.addEventListener('scroll', updatePos, true);
      window.addEventListener('resize', updatePos);
    }
    return () => {
      if (usePortal) {
        window.removeEventListener('scroll', updatePos, true);
        window.removeEventListener('resize', updatePos);
      }
    };
  }, [isOpen, usePortal]);

  const selectedOption = options.find((o) => String(o.value) === String(value));
  const currentLabel = selectedOption ? selectedOption.label : value ? String(value) : placeholder;

  const filteredOptions = useMemo(() => {
    if (!search) return options;
    const normSearch = normalizeText(search);
    return options.filter((o) => normalizeText(o.label).includes(normSearch));
  }, [options, search]);

  if (disabled) {
    return (
      <div className="w-full p-2 border border-gray-200 rounded bg-gray-100 text-gray-500 text-sm truncate select-none italic h-[38px] flex items-center">
        {currentLabel}
      </div>
    );
  }

  let borderClass = 'border-gray-300 hover:border-blue-300';
  let bgClass = 'bg-white';
  let icon: React.ReactNode = null;

  if (isOpen) {
    borderClass = 'ring-2 ring-blue-100 border-blue-400';
  } else if (matchStatus === 'auto') {
    borderClass = 'border-yellow-400 hover:border-yellow-500';
    bgClass = 'bg-yellow-50';
    icon = <span className="text-yellow-600" title="Auto-suggested match">✨</span>;
  } else if (matchStatus === 'manual') {
    borderClass = 'border-blue-400 hover:border-blue-500';
    bgClass = 'bg-blue-50';
  } else if (matchStatus === 'exact') {
    borderClass = 'border-green-300 hover:border-green-400';
    bgClass = 'bg-green-50/60';
  } else if (matchStatus === 'error') {
    borderClass = 'border-red-300 hover:border-red-400';
    bgClass = 'bg-red-50/40';
  }

  const menuContent = (
    <div
      ref={menuRef}
      className="bg-white border border-gray-200 rounded-lg shadow-xl flex flex-col min-w-[200px]"
      style={menuStyle}
    >
      <div className="p-2 border-b border-gray-100">
        <input
          ref={inputRef}
          type="text"
          className="w-full p-1.5 px-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-gray-900"
          placeholder="Type to search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="overflow-y-auto flex-1 p-1">
        {allowClear && (
          <div
            className="p-2 rounded hover:bg-gray-100 cursor-pointer text-gray-500 italic text-sm mb-1"
            onClick={() => {
              onChange('');
              setIsOpen(false);
            }}
          >
            {placeholder} (Clear)
          </div>
        )}
        {filteredOptions.length > 0 ? (
          filteredOptions.map((opt) => (
            <div
              key={opt.value}
              className={`p-2 rounded text-sm mb-0.5 cursor-pointer transition-colors ${
                String(opt.value) === String(value)
                  ? 'bg-blue-50 text-blue-700 font-medium'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
            >
              {opt.label}
            </div>
          ))
        ) : (
          <div className="p-2 text-gray-500 text-sm italic text-center">No results found</div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <div
        className={`w-full p-2 border rounded cursor-pointer flex justify-between items-center text-sm transition-all flex-nowrap h-[38px] ${borderClass} ${bgClass}`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className={`truncate flex items-center gap-1.5 ${!selectedOption && !value ? 'text-gray-400' : 'text-gray-800'}`}>
          {icon}
          {currentLabel}
        </span>
        <span className="text-gray-400 text-xs ml-2 pointer-events-none flex-shrink-0">▼</span>
      </div>
      {isOpen && (usePortal ? createPortal(menuContent, document.body) : menuContent)}
    </div>
  );
};

// --- MultiSelectMenu (matching original filter dropdowns) ---

export const MultiSelectMenu: React.FC<{
  label: string;
  options: IdName[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  toggleOptionEnabled?: boolean;
  onToggleOption?: (enabled: boolean) => void;
  toggleOptionLabel?: string;
}> = ({
  label,
  options,
  selectedIds,
  onChange,
  toggleOptionEnabled,
  onToggleOption,
  toggleOptionLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    if (!search) return options;
    const q = normalizeText(search);
    return options.filter((o) => normalizeText(o.name).includes(q));
  }, [options, search]);

  const toggleId = (id: number) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((i) => i !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`px-3 py-2 border rounded-lg text-sm flex items-center gap-2 transition-colors bg-white ${
          selectedIds.length > 0 || toggleOptionEnabled
            ? 'border-blue-500 text-blue-700 bg-blue-50/50 font-medium'
            : 'border-gray-300 text-gray-700 hover:bg-gray-50'
        }`}
      >
        <span>{label}</span>
        {selectedIds.length > 0 && (
          <span className="bg-blue-600 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
            {selectedIds.length}
          </span>
        )}
        <span className="text-gray-400 text-xs">▼</span>
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-1 w-72 bg-white border border-gray-200 rounded-xl shadow-xl z-40 overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}...`}
              className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {onToggleOption && toggleOptionLabel && (
            <div className="px-3 py-2 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-semibold text-blue-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(toggleOptionEnabled)}
                  onChange={(e) => onToggleOption(e.target.checked)}
                />
                <span>{toggleOptionLabel}</span>
              </label>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="p-3 text-center text-xs text-gray-400 italic">No options found</div>
            ) : (
              filtered.map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-gray-50 rounded cursor-pointer text-sm text-gray-700"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(opt.id)}
                    onChange={() => toggleId(opt.id)}
                  />
                  <span className="truncate">{opt.name}</span>
                </label>
              ))
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="p-2 border-t border-gray-100 bg-gray-50 flex justify-end">
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-xs text-blue-600 hover:text-blue-800 font-semibold"
              >
                Clear selection
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// --- Modals ---

export const ConfirmModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string | React.ReactNode;
  confirmText: string;
  cancelText: string;
  confirmColor?: 'green' | 'red' | 'blue';
}> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText,
  cancelText,
  confirmColor = 'green',
}) => {
  if (!isOpen) return null;

  const confirmClasses =
    confirmColor === 'red'
      ? 'bg-red-600 hover:bg-red-700 focus:ring-red-300'
      : confirmColor === 'blue'
      ? 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-300'
      : 'bg-green-600 hover:bg-green-700 focus:ring-green-300';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-3">{title}</h3>
          <div className="text-gray-600 mb-8 text-base leading-relaxed">{message}</div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-lg text-gray-700 bg-gray-100 hover:bg-gray-200 font-medium transition-colors"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className={`px-5 py-2.5 rounded-lg text-white font-bold transition-colors focus:ring-2 focus:outline-none ${confirmClasses}`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HelpModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
          <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <span className="text-blue-600">ℹ️</span> Mapping Guide &amp; Custom Templates
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 rounded-lg p-1"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="p-6 overflow-y-auto space-y-5 text-gray-700 text-sm leading-relaxed">
          <div>
            <h4 className="font-bold text-gray-900 mb-1.5">Can I use my own Excel file?</h4>
            <p>
              Yes! You can upload either the Excel template generated by this app (recommended — skips manual mapping) or your own custom Excel spreadsheet.
            </p>
            <p className="mt-2 text-amber-800 bg-amber-50 p-3 rounded border border-amber-200">
              <strong>Note:</strong> When uploading a custom file, you will be guided through identifying employees (by Planday API ID, Salary Identifier, Email/Username, or Name) and mapping your spreadsheet columns to the access level fields.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-gray-900 mb-1.5">Assigning Access Levels</h4>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Enter <strong>1 Access Level per row</strong> using the exact access level name from your Planday portal. Duplicate an employee&apos;s row to assign additional access levels.</li>
              <li>In <strong>All or Specific Departments</strong>, enter <code>All</code> for all departments, or specific department names separated by <code>;</code> or <code>,</code>.</li>
              <li>When <code>All</code> is selected, leave <strong>All Members</strong> and <strong>Only Primary Members</strong> blank.</li>
              <li>When specific departments are entered, mark <strong>only one</strong> of <strong>All Members</strong> or <strong>Only Primary Members</strong> with <code>x</code>.</li>
              <li>Assigning always adds/updates the specified access level without removing any other existing access levels.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-gray-900 mb-1.5">Removing Access Levels</h4>
            <p>
              Generate the Remove template to export every employee&apos;s currently assigned access levels (one row per role). Type <code>x</code> in the <strong>Remove Access Level</strong> column for any role you wish to remove, then upload the file.
            </p>
          </div>
        </div>
        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg text-white bg-blue-600 hover:bg-blue-700 font-bold transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

export const ReviewDiscrepanciesModal: React.FC<{
  isOpen: boolean;
  discrepancies: DiscrepancyItem[];
  onCancelUploadNew: () => void;
  onIgnoreAndProceed: () => void;
}> = ({ isOpen, discrepancies, onCancelUploadNew, onIgnoreAndProceed }) => {
  const [search, setSearch] = useState('');

  if (!isOpen || discrepancies.length === 0) return null;

  const filtered = discrepancies.filter((d) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      `row ${d.rowNumber}`.includes(q) ||
      d.idValue.toLowerCase().includes(q) ||
      d.expectedName.toLowerCase().includes(q) ||
      d.uploadedName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-gray-900/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-red-200">
        <div className="p-6 border-b border-gray-100 bg-red-50 flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center flex-shrink-0 shadow-sm">
            <AlertIcon className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-bold text-gray-900">Review Discrepancies</h3>
              <span className="bg-red-200 text-red-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
                {discrepancies.length} Mismatch{discrepancies.length === 1 ? '' : 'es'}
              </span>
            </div>
            <p className="text-sm text-red-800 mt-1">
              Employee identity mismatch detected in your uploaded file.
            </p>
          </div>
        </div>

        <div className="px-6 pt-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 leading-relaxed">
            <strong className="font-semibold block mb-0.5">⚠️ Why did this happen?</strong>
            The employee ID or Email on the rows below belongs to a different employee than the name in your sheet.
            This commonly happens when rows in a spreadsheet accidentally shifted.
          </div>
        </div>

        {discrepancies.length > 4 && (
          <div className="px-6 pt-3">
            <input
              type="text"
              placeholder="Filter mismatched rows..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 space-y-3">
          {filtered.map((d) => (
            <div key={d.rowIndex} className="border border-red-200 bg-red-50/50 rounded-xl p-4">
              <div className="text-sm font-semibold text-gray-900 mb-2.5 flex items-start gap-2">
                <span className="bg-gray-800 text-white text-xs px-2 py-0.5 rounded font-mono font-bold flex-shrink-0">
                  Row {d.rowNumber}
                </span>
                <span className="leading-snug">
                  {d.idMethod === 'USERNAME' ? 'Email/Username' : d.idMethod === 'API_ID' ? 'Planday API ID' : 'Salary ID'}{' '}
                  <code className="bg-white border px-1.5 py-0.5 rounded font-bold text-gray-800 font-mono">{d.idValue}</code>{' '}
                  belongs to <strong className="text-green-700 font-bold">{d.expectedName}</strong>, but your file says{' '}
                  <strong className="text-red-700 font-bold underline decoration-red-400">{d.uploadedName}</strong>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-2 border-t border-red-100">
                <div className="bg-white p-2 rounded border border-gray-200">
                  <span className="text-gray-500 block text-[10px] font-medium uppercase tracking-wider">{d.idField}</span>
                  <span className="font-mono font-semibold text-gray-800">{d.idValue}</span>
                </div>
                <div className="bg-white p-2 rounded border border-green-200">
                  <span className="text-green-700 block text-[10px] font-medium uppercase tracking-wider">Expected in Planday</span>
                  <span className="font-semibold text-green-800">{d.expectedName}</span>
                </div>
                <div className="bg-white p-2 rounded border border-red-200">
                  <span className="text-red-700 block text-[10px] font-medium uppercase tracking-wider">Uploaded in File</span>
                  <span className="font-semibold text-red-800">{d.uploadedName}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 px-6 border-t border-gray-100 bg-gray-50 flex flex-col sm:flex-row justify-between items-center gap-3">
          <p className="text-xs text-gray-500">Please choose how you wish to resolve this before continuing.</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onIgnoreAndProceed}
              className="px-4 py-2.5 rounded-lg text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 font-bold text-sm transition-colors"
            >
              Ignore Warnings &amp; Proceed
            </button>
            <button
              type="button"
              onClick={onCancelUploadNew}
              className="px-5 py-2.5 rounded-lg text-white bg-blue-600 hover:bg-blue-700 font-bold text-sm transition-colors shadow-sm"
            >
              &larr; Cancel &amp; Upload New File
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SharedSalaryIdInfoModal: React.FC<{
  isOpen: boolean;
  sharedGroups: SharedSalaryIdGroup[];
  smartMatchedCount: number;
  unresolvedCount: number;
  onReviewMappings: () => void;
  onProceedToFields?: () => void;
  canProceedToFields?: boolean;
}> = ({
  isOpen,
  sharedGroups,
  smartMatchedCount,
  unresolvedCount,
  onReviewMappings,
  onProceedToFields,
  canProceedToFields,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-gray-900/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-amber-300">
        <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-amber-50 to-orange-50 flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-2xl">
            ⚠️
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-bold text-gray-900">Salary Identifier Check</h3>
              <span className="bg-amber-200 text-amber-900 text-xs font-bold px-2.5 py-0.5 rounded-full">
                {sharedGroups.length} Shared ID{sharedGroups.length === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              Some employees in your Planday portal share the same Salary Identifier.
            </p>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {smartMatchedCount > 0 && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-3.5 text-xs text-green-900">
              <strong className="block font-bold text-sm text-green-800">
                Smart Matching Succeeded ({smartMatchedCount} row{smartMatchedCount === 1 ? '' : 's'})
              </strong>
              Matched rows sharing a Salary Identifier using employee name cross-check.
            </div>
          )}
          {unresolvedCount > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900">
              <strong className="block font-bold text-sm text-amber-800">
                Manual Review Required ({unresolvedCount} row{unresolvedCount === 1 ? '' : 's'})
              </strong>
              These rows could not be disambiguated automatically and need selection in the employee mapping table.
            </div>
          )}

          <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 max-h-56 overflow-y-auto bg-gray-50/50">
            {sharedGroups.map((g) => (
              <div key={g.salaryId} className="p-3 text-xs">
                <span className="font-mono font-bold text-gray-900 bg-white border border-gray-200 px-2 py-0.5 rounded">
                  Salary ID: {g.salaryId}
                </span>
                <div className="text-gray-600 flex flex-wrap gap-x-3 gap-y-1 mt-1.5">
                  {g.employees.map((e) => (
                    <span key={e.id}>
                      <strong>{e.firstName} {e.lastName}</strong>{' '}
                      <span className="text-gray-400 font-mono">(ID: {e.id})</span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 px-6 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onReviewMappings}
            className="px-4 py-2.5 text-xs font-bold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
          >
            Review Employee Mappings
          </button>
          {canProceedToFields && onProceedToFields && (
            <button
              type="button"
              onClick={onProceedToFields}
              className="px-4 py-2.5 text-xs font-bold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              Proceed to Column Mapping &rarr;
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
