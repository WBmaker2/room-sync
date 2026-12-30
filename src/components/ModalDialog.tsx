import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'modal' | 'drawer';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<ModalDialogProps['size']>, string> = {
  sm: 'w-[min(94vw,480px)]',
  md: 'w-[min(94vw,640px)]',
  lg: 'w-[min(95vw,840px)]',
  xl: 'w-[min(96vw,1060px)]',
};

/**
 * 네이티브 <dialog> 기반 모달/드로어 컴포넌트
 * - showModal() 사용으로 포커스 트랩·inert·Esc·복귀 포커스를 브라우저 네이티브 처리
 * - role="dialog", aria-modal 중복 지정 금지 준수
 * - Safari용 light-dismiss fallback (pointerdown + pointerup 외부 판정) 포함
 */
export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  variant = 'modal',
  size = 'md',
  headerExtra,
  footer,
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari 등 closedby="any" 미지원 브라우저용 light-dismiss 폴백
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose();
  };

  if (!open) return null;

  const isDrawer = variant === 'drawer';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className={isDrawer ? 'drawer-dialog' : ''}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div
        className={
          isDrawer
            ? 'flex h-full w-full flex-col bg-white shadow-2xl border-l border-slate-200'
            : `flex max-h-[90dvh] flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden ${SIZE_CLASSES[size]}`
        }
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 bg-slate-50/80 shrink-0">
          <div className="min-w-0">
            <h1 id={titleId} className="text-lg font-bold text-slate-900 leading-snug">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerExtra}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="닫기"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/90 px-6 py-3.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
};
