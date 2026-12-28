import { useState } from 'react';
import {
  Coins,
  Crown,
  Gamepad2,
  Gem,
  Layers,
  Share2,
  Shield,
  Smartphone,
  Sparkles,
  Ticket,
} from 'lucide-react';
import type { GameBadgeType, TopupProduct } from '../types/store';

interface ProductArtworkProps {
  product: TopupProduct;
  badge?: GameBadgeType;
  className?: string;
}

export function ProductArtwork({
  product,
  badge = 'none',
  className = '',
}: ProductArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const renderBadge = () => {
    if (badge !== 'hot' && badge !== 'new') return null;
    const isHot = badge === 'hot';
    return (
      <span
        className={`absolute top-2 right-2 z-10 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-xs ${
          isHot
            ? 'bg-rose-600 text-white'
            : 'bg-emerald-600 text-white'
        }`}
      >
        {isHot ? 'Hot' : 'New'}
      </span>
    );
  };

  const renderIcon = () => {
    const iconProps = { className: 'w-6 h-6 sm:w-7 sm:h-7 text-white/95 drop-shadow-sm', 'aria-hidden': true as const };
    switch (product.iconKey) {
      case 'diamond':
        return <Gem {...iconProps} />;
      case 'uc':
        return <Coins {...iconProps} />;
      case 'shield':
        return <Shield {...iconProps} />;
      case 'crown':
        return <Crown {...iconProps} />;
      case 'voucher':
        return <Ticket {...iconProps} />;
      case 'sparkles':
        return <Sparkles {...iconProps} />;
      case 'mobile':
        return <Smartphone {...iconProps} />;
      case 'social':
        return <Share2 {...iconProps} />;
      case 'app':
        return <Layers {...iconProps} />;
      case 'gamepad':
      default:
        return <Gamepad2 {...iconProps} />;
    }
  };

  if (product.imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
        {renderBadge()}
        <img
          src={product.imageUrl}
          alt={product.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center p-2.5 text-center ${className}`}
      style={{
        background: `linear-gradient(135deg, ${product.accentFrom} 0%, ${product.accentTo} 100%)`,
      }}
    >
      {renderBadge()}
      <div
        className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shadow-inner shrink-0"
        aria-hidden="true"
      >
        {renderIcon()}
      </div>
      <span
        aria-hidden="true"
        className="mt-1.5 text-[10px] font-semibold tracking-wide text-white/90 truncate max-w-full"
      >
        {product.categoryLabel}
      </span>
    </div>
  );
}
