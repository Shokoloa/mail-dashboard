import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export function useToasts() {
    const [toasts, setToasts] = useState([]);
    const nextId = useRef(0);

    const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

    // push("success" | "error" | "info", message, { action: { label, onClick } })
    const push = useCallback((type, message, { action } = {}) => {
        const id = ++nextId.current;
        setToasts((t) => [...t.slice(-2), { id, type, message, action }]);
        setTimeout(() => dismiss(id), type === "error" ? 6000 : 4500);
    }, [dismiss]);

    return { toasts, push, dismiss };
}

const ICONS = {
    success: <CheckCircle2 size={16} className="text-accent shrink-0" />,
    error: <AlertCircle size={16} className="text-danger shrink-0" />,
    info: <Info size={16} className="text-muted shrink-0" />,
};

export default function Toaster({ toasts, onDismiss }) {
    return (
        <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96 pointer-events-none">
            <AnimatePresence>
                {toasts.map((t) => (
                    <motion.div
                        key={t.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.15 }}
                        role={t.type === "error" ? "alert" : "status"}
                        className="pointer-events-auto flex items-center gap-3 rounded-lg border border-line bg-app shadow-lg px-3.5 py-3 text-sm"
                    >
                        {ICONS[t.type]}
                        <span className="flex-1 min-w-0">{t.message}</span>
                        {t.action && (
                            <button
                                onClick={() => {
                                    t.action.onClick();
                                    onDismiss(t.id);
                                }}
                                className="font-medium text-accent hover:underline shrink-0"
                            >
                                {t.action.label}
                            </button>
                        )}
                        <button onClick={() => onDismiss(t.id)} aria-label="Fermer" className="text-muted hover:text-fg shrink-0">
                            <X size={14} />
                        </button>
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
}