import { buildWhatsAppUrl } from '../utils/adminLogic';

interface WhatsAppFloatingButtonProps {
  whatsappNumber?: string;
}

export function WhatsAppFloatingButton({
  whatsappNumber,
}: WhatsAppFloatingButtonProps) {
  const waUrl = buildWhatsAppUrl(whatsappNumber);
  if (!waUrl) return null;

  return (
    <div
      data-testid="whatsapp-floating-button"
      className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 flex items-center gap-3 group"
    >
      <span
        id="whatsapp-floating-tooltip"
        role="tooltip"
        className="pointer-events-none select-none px-3 py-1.5 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700/90 text-slate-100 text-xs font-semibold shadow-xl whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-200"
      >
        Need help? Chat with us
      </span>

      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with us on WhatsApp"
        aria-describedby="whatsapp-floating-tooltip"
        className="relative inline-flex items-center justify-center w-14 h-14 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)] focus-visible:ring-offset-2"
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[#25D366]/45 animate-ping motion-reduce:animate-none [animation-duration:2.6s]"
        />
        <span
          aria-hidden="true"
          className="relative w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-lg shadow-emerald-950/35 ring-2 ring-white/90 flex items-center justify-center transition-transform duration-200 group-hover:scale-105"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-7 h-7 fill-current"
            aria-hidden="true"
          >
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.08c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.14-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.19-1.18-1.57-1.18-2.99 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.77-.36.19 0 .39.01.56.01.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.31-.29.48-.14.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.36 1.45.29.15.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.12.07.69-.17 1.37z" />
          </svg>
        </span>
      </a>
    </div>
  );
}
