import { useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, ImageOff } from 'lucide-react';
import { A11y, Autoplay, Navigation, Pagination } from 'swiper/modules';
import type { Swiper as SwiperInstance } from 'swiper';
import { Swiper, SwiperSlide } from 'swiper/react';
import type { GeneralSettings, HeroSlide } from '../types/store';
import { SkeletonBanner } from './Skeletons';

interface HeroCarouselProps {
  slides: HeroSlide[];
  general?: GeneralSettings;
  loading?: boolean;
  onSelectProduct: (productId: string) => void;
  onNavigate?: (target: string) => void;
  onScrollToGames?: () => void;
}

function isExternalHttpUrl(url?: string): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

export function HeroCarousel({
  slides,
  general,
  loading = false,
  onSelectProduct,
  onNavigate,
  onScrollToGames,
}: HeroCarouselProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const swiperRef = useRef<SwiperInstance | null>(null);

  if (loading) {
    return <SkeletonBanner />;
  }

  const handleEmptyCtaClick = () => {
    if (onScrollToGames) {
      onScrollToGames();
      return;
    }
    if (onNavigate) {
      onNavigate('#games-catalog');
      return;
    }
    if (typeof document !== 'undefined') {
      document
        .getElementById('games-catalog')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (slides.length === 0) {
    const emptyTitle =
      general?.heroTitle?.trim() || 'Game Top-Up & Digital Vouchers BD';
    const emptySubtitle =
      general?.heroSubtitle?.trim() ||
      'নিচের যেকোনো গেম বা সার্ভিস সিলেক্ট করে bKash, Nagad, Rocket বা Joldi Wallet দিয়ে অর্ডার করুন (ডেলিভারি ১–৩০ মিনিট)।';
    const emptyCta = general?.heroCtaLabel?.trim() || 'Order Top-Up';

    return (
      <div className="hero-banner-glow-frame overflow-hidden w-full max-w-full">
        <section
          aria-label="Storefront welcome"
          className="rounded-[14px] bg-[var(--card-bg-dark)] border border-transparent glass-card-dark px-6 sm:px-10 py-10 text-white"
        >
          <p className="text-xs font-medium text-[var(--primary-accent-light)]">২৪/৭ অর্ডার · bKash / Nagad / Rocket / Upay</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight">
            {emptyTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-300 max-w-xl">{emptySubtitle}</p>
          <div className="mt-5">
            <button
              type="button"
              onClick={handleEmptyCtaClick}
              className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-on)] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{emptyCta}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  const handleInternalRedirect = (rawTarget: string) => {
    const target = rawTarget.trim();
    if (!target) return;
    if (onNavigate) {
      onNavigate(target);
      return;
    }
    if (target === '#games-catalog' || target === '#catalog') {
      if (onScrollToGames) {
        onScrollToGames();
      } else if (typeof document !== 'undefined') {
        document
          .getElementById('games-catalog')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (target.startsWith('#')) {
      window.history.pushState(null, '', `/${target}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    if (target.startsWith('/')) {
      window.history.pushState(null, '', target);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    onSelectProduct(target);
  };

  const renderSlideContent = (slide: HeroSlide, index: number) => {
    const imgKey = `${slide.id}::${slide.imageUrl}`;
    const imgFailed = Boolean(failedImages[imgKey]);
    const effectiveTitle =
      index === 0 ? general?.heroTitle?.trim() || slide.title : slide.title;
    const effectiveSubtitle =
      index === 0 ? general?.heroSubtitle?.trim() || slide.subtitle : slide.subtitle;
    const effectiveCta =
      index === 0 ? general?.heroCtaLabel?.trim() || slide.ctaLabel : slide.ctaLabel;
    const hasOverlayText = Boolean(
      effectiveTitle || slide.eyebrow || effectiveSubtitle
    );
    const resolvedLink =
      slide.redirectLink?.trim() ||
      slide.targetProductId?.trim() ||
      '';
    const isExternal = isExternalHttpUrl(resolvedLink);

    const hasSlideImage = Boolean(slide.imageUrl && slide.imageUrl.trim());
    const mediaImageClass =
      'relative z-[1] w-full h-auto max-h-none object-contain object-center [mask-image:linear-gradient(to_bottom,transparent_0%,black_3%,black_97%,transparent_100%)] sm:[mask-image:none] sm:h-full sm:max-h-none sm:object-cover block';

    const mediaLayer = (
      <>
        {hasSlideImage && !imgFailed ? (
          <>
            <img
              src={slide.imageUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="sm:hidden absolute inset-0 w-full h-full object-cover scale-125 blur-2xl brightness-75 saturate-150 pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="sm:hidden absolute inset-0 bg-gradient-to-b from-slate-950/35 via-transparent to-slate-950/55 pointer-events-none"
            />
            <img
              src={slide.imageUrl}
              alt={effectiveTitle || 'Promotional banner'}
              referrerPolicy="no-referrer"
              onLoad={() => swiperRef.current?.updateAutoHeight()}
              onError={() =>
                setFailedImages((prev) => ({
                  ...prev,
                  [imgKey]: true,
                }))
              }
              className={mediaImageClass}
            />
          </>
        ) : hasSlideImage && imgFailed ? (
          <div
            aria-hidden="true"
            className="w-full aspect-[16/9] sm:aspect-auto sm:h-full bg-gradient-to-br from-slate-900 via-[var(--primary-dark)] to-slate-900 flex items-center justify-center"
          >
            <ImageOff className="w-10 h-10 text-slate-600" />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="w-full aspect-[16/9] sm:aspect-auto sm:h-full bg-gradient-to-br from-slate-950 via-[var(--primary-dark)] to-slate-900"
          />
        )}

        {hasOverlayText && (
          <div
            className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-slate-950/15"
            aria-hidden="true"
          />
        )}
      </>
    );

    return (
      <div
        className={
          hasOverlayText
            ? 'relative w-full max-w-full min-h-[190px] sm:min-h-0 sm:h-[310px] lg:h-[360px] grid sm:flex sm:items-center overflow-hidden bg-slate-900'
            : 'relative w-full max-w-full min-h-[190px] sm:min-h-0 sm:h-[310px] lg:h-[360px] flex items-center justify-center overflow-hidden bg-slate-950'
        }
      >
        {!hasOverlayText && resolvedLink ? (
          isExternal ? (
            <a
              href={resolvedLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open promotional banner link"
              className="relative flex w-full min-h-[190px] sm:min-h-0 sm:h-full items-center justify-center overflow-hidden"
            >
              {mediaLayer}
            </a>
          ) : (
            <button
              type="button"
              onClick={() => handleInternalRedirect(resolvedLink)}
              aria-label="Open promotional banner destination"
              className="relative flex w-full min-h-[190px] sm:min-h-0 sm:h-full items-center justify-center overflow-hidden cursor-pointer text-left"
            >
              {mediaLayer}
            </button>
          )
        ) : !hasOverlayText ? (
          <div className="relative flex w-full min-h-[190px] sm:min-h-0 sm:h-full items-center justify-center overflow-hidden">
            {mediaLayer}
          </div>
        ) : (
          <div className="col-start-1 row-start-1 relative flex items-center justify-center w-full min-h-[190px] sm:min-h-0 sm:block sm:absolute sm:inset-0 sm:h-full overflow-hidden">
            {mediaLayer}
          </div>
        )}

        {hasOverlayText && (
          <div className="col-start-1 row-start-1 relative z-10 flex flex-col justify-center px-5 py-4 sm:px-16 lg:px-20 sm:py-0 max-w-2xl">
            {slide.eyebrow && (
              <p className="text-xs sm:text-sm font-medium text-[var(--primary-accent-light)] tracking-wide">
                {slide.eyebrow}
              </p>
            )}
            {effectiveTitle && (
              <h2
                className="mt-1.5 font-display text-xl sm:text-4xl font-bold text-white tracking-tight leading-tight line-clamp-2"
                style={{ textWrap: 'balance' }}
              >
                {effectiveTitle}
              </h2>
            )}
            {effectiveSubtitle && (
              <p className="mt-2 sm:mt-3 text-xs sm:text-base text-slate-200 max-w-xl leading-relaxed line-clamp-2">
                {effectiveSubtitle}
              </p>
            )}

            {resolvedLink && (
              <div className="mt-4 sm:mt-5 flex items-center gap-3">
                {isExternal ? (
                  <a
                    href={resolvedLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-on)] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
                  >
                    <span>{effectiveCta || 'Explore Offer'}</span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleInternalRedirect(resolvedLink)}
                    className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-on)] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
                  >
                    <span>{effectiveCta || 'Order Now'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const swiperKey = slides.map((s) => `${s.id}:${s.imageUrl}`).join('|');

  return (
    <div className="hero-banner-glow-frame overflow-hidden w-full max-w-full">
      <section
        aria-label="Featured promotions"
        className="relative w-full max-w-full rounded-[14px] overflow-hidden bg-[var(--card-bg-dark)]"
      >
      <Swiper
        key={swiperKey}
        onSwiper={(swiper) => {
          swiperRef.current = swiper;
        }}
        onSlideChange={(swiper) => {
          swiper.updateAutoHeight();
        }}
        onResize={(swiper) => {
          swiper.updateAutoHeight();
        }}
        observer={true}
        observeParents={true}
        modules={[Autoplay, Navigation, Pagination, A11y]}
        slidesPerView={1}
        spaceBetween={0}
        autoHeight={true}
        loop={slides.length > 1}
        autoplay={
          slides.length > 1
            ? { delay: 6000, disableOnInteraction: false, pauseOnMouseEnter: true }
            : false
        }
        navigation={
          slides.length > 1
            ? {
                prevEl: '.hero-swiper-prev',
                nextEl: '.hero-swiper-next',
              }
            : false
        }
        pagination={slides.length > 1 ? { clickable: true } : false}
        className="hero-swiper w-full max-w-full overflow-hidden"
      >
        {slides.map((slide, idx) => (
          <SwiperSlide key={slide.id}>{renderSlideContent(slide, idx)}</SwiperSlide>
        ))}
      </Swiper>

      {slides.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            className="hero-swiper-prev hidden sm:flex absolute z-20 left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/60 hover:bg-slate-900/85 text-white items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label="Next slide"
            className="hero-swiper-next hidden sm:flex absolute z-20 right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/60 hover:bg-slate-900/85 text-white items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </>
      )}
      </section>
    </div>
  );
}
