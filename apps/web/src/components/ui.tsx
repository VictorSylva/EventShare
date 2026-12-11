import React, { createContext, useCallback, useContext, useState } from 'react';
import { Camera, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useBrand } from '../context/BrandContext';

export function BrandMark({
  dark = false,
  size = 'md',
}: {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const { brand } = useBrand();
  const boxSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {brand.logoUrl ? (
        <img
          src={brand.logoUrl}
          alt={brand.brandName}
          className={`${boxSize} rounded-xl object-cover border border-black/10`}
        />
      ) : (
        <span
          className={`${boxSize} rounded-xl flex items-center justify-center text-white shadow-sm`}
          style={{ backgroundColor: brand.accentColor || '#B45309' }}
        >
          <Camera className="w-4 h-4" />
        </span>
      )}
      <span
        className={`font-display font-semibold tracking-tight ${textSize} ${
          dark ? 'text-white' : 'text-[#181615]'
        }`}
      >
        {brand.logoText || brand.brandName}
      </span>
    </span>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const { brand } = useBrand();
  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-4 py-2.5 text-sm rounded-xl',
    lg: 'px-6 py-3.5 text-base rounded-xl',
  }[size];

  const variants = {
    primary: 'text-white shadow-sm hover:opacity-95 active:scale-[0.99]',
    secondary: 'bg-[#F3EFEA] text-[#181615] hover:bg-[#EAE3DA]',
    outline: 'bg-white border border-black/12 text-[#181615] hover:bg-[#FAF8F5]',
    ghost: 'text-[#5C5752] hover:text-[#181615] hover:bg-black/5',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  }[variant];

  const style =
    variant === 'primary'
      ? { backgroundColor: brand.primaryColor || '#181615', ...props.style }
      : props.style;

  return (
    <button
      {...props}
      style={style}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizes} ${variants} ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white rounded-2xl border border-black/8 shadow-[0_1px_2px_rgba(24,22,21,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  const tones = {
    neutral: 'bg-stone-100 text-stone-700 border-stone-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-red-50 text-red-800 border-red-200',
    accent: 'bg-orange-50 text-amber-900 border-amber-200',
  }[tone];

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${tones}`}
    >
      {children}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-2xl shadow-2xl border border-black/10 overflow-hidden max-h-[90vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/8">
          <h3 className="font-display text-2xl font-semibold text-[#181615]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function LoadingScreen({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-stone-500">
      <div className="h-8 w-8 rounded-full border-2 border-stone-300 border-t-stone-800 animate-spin" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="text-center py-14 px-6 rounded-2xl border border-dashed border-stone-300 bg-white/60">
      <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-[#F3EFEA] text-stone-700 flex items-center justify-center">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-[#181615]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#5C5752] max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
}

const ToastContext = createContext<{
  toast: (message: string, type?: 'success' | 'error') => void;
}>({ toast: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((i) => i.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {items.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm animate-fade-in ${
              item.type === 'error'
                ? 'bg-red-950 text-red-50 border-red-800'
                : 'bg-[#181615] text-white border-white/10'
            }`}
          >
            {item.type === 'error' ? (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-300" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
            )}
            <span className="flex-1">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
