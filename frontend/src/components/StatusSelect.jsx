import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import StatusBadge from './ui/StatusBadge';
import { getStatusDefinition, statusToneIconClasses } from './ui/statusDefinitions';
import { CLIENT_STATUS_PHASES } from '../utils/clientStatus';

// Fases dos ativos em duas colunas no computador; no celular, uma coluna com rolagem.
const STATUS_PHASE_COLUMNS = [CLIENT_STATUS_PHASES.slice(0, 3), CLIENT_STATUS_PHASES.slice(3)];

/**
 * Seletor de status com as opções agrupadas por fase, como no Kanban.
 * `columns` reparte as fases em colunas; `emptyOption` ({ status, label, hint }) oferece
 * "nenhum" no topo, com valor null; `noun` nomeia o que se altera ("status", "etapa").
 * `plain` troca a etiqueta colorida por texto, quando a fase já aparece ao lado.
 */
export default function StatusSelect({
    currentStatus,
    clientName,
    onChange,
    disabled = false,
    loading = false,
    phases = CLIENT_STATUS_PHASES,
    columns = STATUS_PHASE_COLUMNS,
    emptyOption = null,
    noun = 'status',
    size = 'sm',
    plain = false,
}) {
    const [open, setOpen] = useState(false);
    const buttonRef = useRef(null);
    const popoverRef = useRef(null);
    const current = currentStatus || null;
    const wide = columns.length > 1;
    const actionLabel = `Alterar ${noun}`;

    const handleSelect = (status) => {
        if (disabled) return;
        setOpen(false);
        buttonRef.current?.focus();
        if (status !== current) onChange?.(status);
    };

    // Posiciona junto ao botão, dentro da tela, e leva o foco à opção atual.
    useLayoutEffect(() => {
        if (!open) return;
        const updatePosition = (event) => {
            const popover = popoverRef.current;
            const button = buttonRef.current;
            if (!popover || !button || (event?.type === 'scroll' && popover.contains(event.target))) return;
            const margin = 8;
            const gap = 6;
            const rect = button.getBoundingClientRect();
            popover.style.maxHeight = `${window.innerHeight - margin * 2}px`;
            const box = popover.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
            const spaceAbove = rect.top - gap - margin;
            const openUpwards = spaceBelow < box.height && spaceAbove > spaceBelow;
            const preferredTop = openUpwards ? rect.top - box.height - gap : rect.bottom + gap;
            popover.style.top = `${Math.max(margin, Math.min(preferredTop, window.innerHeight - box.height - margin))}px`;
            popover.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - box.width - margin))}px`;
            popover.style.visibility = 'visible';
        };

        updatePosition();
        const popover = popoverRef.current;
        const activeOption = popover?.querySelector('[aria-selected="true"] button') || popover?.querySelector('[role="option"] button');
        if (activeOption) {
            if (popover.scrollHeight > popover.clientHeight) popover.scrollTop = Math.max(0, activeOption.offsetTop - popover.clientHeight / 2);
            activeOption.focus({ preventScroll: true });
        }
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [open]);

    // Fecha ao clicar fora ou com Esc.
    useEffect(() => {
        if (!open) return;
        const handleMouseDown = (event) => {
            if (!buttonRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false);
        };
        const handleEscape = (event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            setOpen(false);
            buttonRef.current?.focus();
        };
        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleEscape, true);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleEscape, true);
        };
    }, [open]);

    // Setas percorrem as opções na ordem do processo.
    const handleKeyDown = (event) => {
        if (event.key === 'Tab') {
            setOpen(false);
            return;
        }
        const options = [...popoverRef.current.querySelectorAll('[role="option"] button')];
        const index = options.indexOf(document.activeElement);
        const next = {
            ArrowDown: options[Math.min(options.length - 1, index + 1)],
            ArrowUp: options[Math.max(0, index - 1)],
            Home: options[0],
            End: options[options.length - 1],
        }[event.key];
        if (next) {
            event.preventDefault();
            next.focus();
        }
    };

    const renderOption = (value, label, hint = null) => {
        const { icon: Icon, tone } = getStatusDefinition(value || emptyOption?.status);
        const active = value === current;
        return (
            <div key={value || 'none'} role="option" aria-selected={active}>
                <button
                    type="button"
                    onClick={() => handleSelect(value)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${active ? 'bg-primary/10 font-semibold text-primary' : 'font-medium text-gray-700 hover:bg-gray-50 focus-visible:bg-gray-50'}`}
                >
                    <Icon size={16} className={`shrink-0 ${statusToneIconClasses[tone] || 'text-gray-500'}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 leading-5">
                        {label}
                        {hint && <span className="ml-1.5 text-xs font-normal text-gray-400">{hint}</span>}
                    </span>
                    {active && <Check size={16} className="shrink-0 text-primary" aria-hidden="true" />}
                </button>
            </div>
        );
    };

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => !disabled && setOpen(value => !value)}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                title={disabled ? undefined : actionLabel}
                className={plain
                    ? `group flex min-w-0 max-w-full items-center gap-1 rounded text-left text-sm font-medium text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${disabled ? 'cursor-not-allowed' : 'hover:text-primary'}`
                    : `group flex max-w-full items-center gap-1 rounded-full transition-all ${disabled ? 'cursor-not-allowed opacity-50' : 'hover:shadow-sm active:scale-[0.97]'}`}
            >
                {plain ? <span className="truncate">{current || emptyOption?.label}</span> : <StatusBadge
                    status={current || emptyOption?.status}
                    label={current ? undefined : emptyOption?.label}
                    loading={loading}
                    size={size}
                />}
                {plain && loading ? <Loader2 size={14} className="shrink-0 animate-spin text-gray-400" aria-hidden="true" /> : <ChevronDown size={14} className={`${plain ? 'text-gray-400' : ''} shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />}
            </button>
            {open && !disabled && createPortal(
                <div
                    ref={popoverRef}
                    role="listbox"
                    aria-label={clientName ? `${actionLabel} de ${clientName}` : actionLabel}
                    onKeyDown={handleKeyDown}
                    style={{ visibility: 'hidden', width: wide ? 'min(32rem, calc(100vw - 16px))' : 'min(17.5rem, calc(100vw - 16px))' }}
                    className="fixed z-[9999] overflow-y-auto overscroll-contain rounded-2xl border border-gray-200 bg-white p-2 shadow-xl ring-1 ring-black/5"
                >
                    {emptyOption && (
                        <div className="border-b border-gray-100 pb-1">
                            {renderOption(null, emptyOption.label, emptyOption.hint)}
                        </div>
                    )}
                    <div className={`grid gap-x-2 ${wide ? 'sm:grid-cols-2' : ''}`}>
                        {columns.map(columnPhases => (
                            <div key={columnPhases[0].label}>
                                {columnPhases.map(phase => {
                                    const phaseNumber = phases.indexOf(phase) + 1;
                                    const currentPhase = phase.statuses.includes(current);
                                    return (
                                        <div key={phase.label} role="group" aria-label={`Fase ${phaseNumber}: ${phase.label}`} className="pb-1">
                                            <p aria-hidden="true" className={`flex items-center gap-1.5 px-2.5 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide ${currentPhase ? 'text-primary' : 'text-gray-400'}`}>
                                                {phaseNumber}. {phase.label}
                                                {currentPhase && <span className="font-semibold normal-case tracking-normal">· fase atual</span>}
                                            </p>
                                            {phase.statuses.map(status => renderOption(status, status))}
                                        </div>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
