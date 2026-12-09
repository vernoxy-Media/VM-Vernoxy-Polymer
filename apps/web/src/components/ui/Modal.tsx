import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
  drawer?: boolean; // Maintained for backwards compatibility; all modals now open as centered popups
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'lg'
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Popups are sized generously so forms are comfortable to fill (phones stay full width)
  const maxWidthClasses = {
    sm: 'max-w-md', // 448px
    md: 'max-w-xl', // 576px - short forms and confirmations
    lg: 'max-w-2xl', // 672px
    xl: 'max-w-4xl', // 896px - standard entry forms (e.g. supplier)
    '2xl': 'max-w-4xl', // 896px
    '3xl': 'max-w-5xl', // 1024px - larger forms (customer, grade, enquiry)
    '4xl': 'max-w-6xl', // 1152px - multi-section forms (sales order, batch, receipt)
    '5xl': 'max-w-7xl' // 1280px - detail views with wide tables
  }[maxWidth] || 'max-w-2xl';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex min-h-full items-center justify-center p-2 sm:p-4 text-center">
        {/* Backdrop */}
        <div 
          className="fixed inset-0 bg-slate-900/40 transition-opacity"
          onClick={onClose}
        />
        
        {/* Dialog Box (Centered Popup) */}
        <div className={`relative w-full ${maxWidthClasses} transform overflow-hidden rounded-2xl bg-white text-left shadow-lg transition-all border border-slate-200 my-2 sm:my-8 flex flex-col max-h-[94vh] sm:max-h-[90vh]`}>
          {/* Header */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
            <div className="min-w-0 pr-3">
              <h2 className="text-base font-semibold text-slate-900 truncate">{title}</h2>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          {/* Content */}
          <div className="px-3.5 sm:px-6 py-4 sm:py-5 max-h-[calc(94vh-65px)] sm:max-h-[82vh] overflow-y-auto flex-1 touch-scroll overscroll-contain">{children}</div>
        </div>
      </div>
    </div>
  );
};
