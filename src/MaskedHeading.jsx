'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { gsap } from 'gsap';
import './MaskedHeading.css';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export default function MaskedHeading({
  text,
  tag = 'h2',
  mediaType = 'image',
  src = '',
  poster = '',
  fillScale = 1.25,
  parallax = 26,
  drift = 18,
  hoverZoom = 0,
  brightness = 1,
  saturation = 1,
  grayscale = false,
  tint = '',
  spotlight = false,
  spotlightRadius = 160,
  outline = false,
  outlineColor = '',
  outlineWidth = 1,
  reveal = 'rise',
  duration = 1.1,
  stagger = 0.09,
  trigger = 'view',
  align = 'center',
  weight = 700,
  tracking = -0.03,
  lineHeight = 1.06,
  textScale = 0.115,
  className = '',
  style,
  ...rest
}) {
  const rootRef = useRef(null);
  const measureRef = useRef(null);
  const revealRef = useRef(null);
  const clipRef = useRef(null);
  const mediaRef = useRef(null);
  const wordRefs = useRef([]);
  const baseRefs = useRef([]);
  const glyphRefs = useRef([]);
  const outlineRefs = useRef([]);
  const boxesRef = useRef([]);
  const statesRef = useRef([]);
  const tweenRef = useRef(null);
  const wakeRef = useRef(() => {});
  const settingsRef = useRef({});
  const offsetRef = useRef({ x: 0, y: 0, tx: 0, ty: 0, zoom: 0 });
  const clipId = `mh-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const words = useMemo(() => String(text ?? '').split(/\s+/).filter(Boolean), [text]);
  const glyphs = useMemo(() => words.flatMap((word, wordIndex) => Array.from(word).map(char => ({ char, wordIndex }))), [words]);

  useIsoLayoutEffect(() => {
    settingsRef.current = { fillScale, parallax, drift, hoverZoom, brightness, saturation, grayscale, textScale };
  }, [fillScale, parallax, drift, hoverZoom, brightness, saturation, grayscale, textScale]);

  const placeMedia = useCallback(() => {
    const root = rootRef.current;
    const media = mediaRef.current;
    if (!root || !media) return;
    const settings = settingsRef.current;
    const offset = offsetRef.current;
    const scale = settings.fillScale * (1 + Math.max(0, offset.zoom));
    const maxX = Math.max(0, ((scale - 1) / 2) * root.clientWidth);
    const maxY = Math.max(0, ((scale - 1) / 2) * root.clientHeight);
    media.style.transform = `translate3d(${clamp(offset.x, -maxX, maxX).toFixed(2)}px, ${clamp(offset.y, -maxY, maxY).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    media.style.filter = `brightness(${settings.brightness}) saturate(${settings.saturation})${settings.grayscale ? ' grayscale(1)' : ''}`;
  }, []);

  const renderGlyphs = useCallback(() => {
    glyphRefs.current.forEach((glyph, index) => {
      const box = boxesRef.current[index];
      const state = statesRef.current[index];
      if (!glyph || !box || !state || (state.x === 0 && state.y === 0 && state.s === 1)) {
        glyph?.removeAttribute('transform');
        return;
      }
      const scale = Math.max(state.s, 0.0001);
      const x = box.cx * (1 - scale) + state.x * (box.cx - box.lc);
      const y = box.cy * (1 - scale) + state.y;
      glyph.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})`);
    });
  }, []);

  const sync = useCallback(() => {
    const root = rootRef.current;
    const measure = measureRef.current;
    if (!root || !measure) return;
    root.style.fontSize = `${clamp(root.clientWidth * settingsRef.current.textScale, 20, 200).toFixed(1)}px`;
    const computed = window.getComputedStyle(measure);
    const fontSize = parseFloat(computed.fontSize) || 48;
    const rootRect = root.getBoundingClientRect();
    const ratio = root.offsetWidth ? rootRect.width / root.offsetWidth || 1 : 1;
    const range = document.createRange();
    const boxes = [];
    let index = 0;

    wordRefs.current.forEach((word, wordIndex) => {
      const baseline = baseRefs.current[wordIndex];
      const node = word?.firstChild;
      if (!word || !baseline || !node || node.nodeType !== Node.TEXT_NODE) return;
      const wordRect = word.getBoundingClientRect();
      let offset = 0;
      for (const char of Array.from(node.data)) {
        range.setStart(node, offset);
        range.setEnd(node, offset + char.length);
        offset += char.length;
        const rect = range.getBoundingClientRect();
        const x = word.offsetLeft + (rect.left - wordRect.left) / ratio;
        const width = rect.width / ratio;
        const y = baseline.offsetTop;
        boxes[index] = { x, y, w: width, cx: x + width / 2, cy: y - fontSize * 0.36, lc: 0 };
        index += 1;
      }
    });

    const lines = new Map();
    boxes.forEach(box => {
      const line = lines.get(box.y) ?? { left: Infinity, right: -Infinity };
      line.left = Math.min(line.left, box.x);
      line.right = Math.max(line.right, box.x + box.w);
      lines.set(box.y, line);
    });
    boxes.forEach(box => { box.lc = (lines.get(box.y).left + lines.get(box.y).right) / 2; });
    boxesRef.current = boxes;

    const setFont = element => {
      if (!element) return;
      element.style.fontFamily = computed.fontFamily;
      element.style.fontSize = computed.fontSize;
      element.style.fontWeight = computed.fontWeight;
      element.style.fontStyle = computed.fontStyle;
      element.style.letterSpacing = computed.letterSpacing;
    };
    boxes.forEach((box, glyphIndex) => {
      for (const element of [glyphRefs.current[glyphIndex], outlineRefs.current[glyphIndex]]) {
        if (!element) continue;
        element.setAttribute('x', box.x.toFixed(2));
        element.setAttribute('y', `${box.y}`);
        setFont(element);
      }
    });
    renderGlyphs();
    placeMedia();
  }, [placeMedia, renderGlyphs]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let alive = true;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let visible = true;
    let hovering = false;
    let needsSync = false;
    const offset = offsetRef.current;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const wake = () => {
      if (raf || !alive) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const frame = now => {
      raf = 0;
      if (needsSync) {
        needsSync = false;
        sync();
      }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const still = !!reducedMotion?.matches;
      if (still) {
        offset.x = 0;
        offset.y = 0;
        offset.zoom = 0;
      } else {
        clock += dt;
        const ease = 1 - Math.exp(-dt / 0.18);
        offset.x += (offset.tx + Math.sin(clock * 0.21) * settingsRef.current.drift - offset.x) * ease;
        offset.y += (offset.ty + Math.cos(clock * 0.17) * settingsRef.current.drift * 0.6 - offset.y) * ease;
        offset.zoom += ((hovering ? settingsRef.current.hoverZoom : 0) - offset.zoom) * (1 - Math.exp(-dt / 0.35));
      }
      placeMedia();
      if (visible && !still && alive) raf = requestAnimationFrame(frame);
    };
    const onMove = event => {
      const rect = root.getBoundingClientRect();
      offset.tx = clamp(((event.clientX - rect.left) / (rect.width || 1)) * 2 - 1, -1, 1) * -Math.max(0, settingsRef.current.parallax);
      offset.ty = clamp(((event.clientY - rect.top) / (rect.height || 1)) * 2 - 1, -1, 1) * -Math.max(0, settingsRef.current.parallax);
    };
    const onEnter = event => {
      hovering = event.pointerType !== 'touch';
      onMove(event);
      wake();
    };
    const onLeave = () => {
      hovering = false;
      offset.tx = 0;
      offset.ty = 0;
      wake();
    };
    const resizeObserver = new ResizeObserver(() => {
      needsSync = true;
      wake();
    });
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    resizeObserver.observe(root);
    visibilityObserver.observe(root);
    wakeRef.current = wake;
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointerleave', onLeave);
    wake();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointerleave', onLeave);
      wakeRef.current = () => {};
    };
  }, [placeMedia, sync]);

  useEffect(() => {
    const video = mediaRef.current?.querySelector('video');
    if (video && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) video.pause();
  }, [mediaType, src]);

  useIsoLayoutEffect(() => {
    sync();
    document.fonts?.addEventListener('loadingdone', sync);
    return () => document.fonts?.removeEventListener('loadingdone', sync);
  }, [sync, words, tag, align, weight, tracking, lineHeight, textScale, outline]);

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    const layer = revealRef.current;
    if (!root || !layer) return undefined;
    const states = glyphs.map(() => ({ x: 0, y: 0, s: 1 }));
    statesRef.current = states;
    const fontSize = () => parseFloat(window.getComputedStyle(root).fontSize) || 48;
    const settle = () => {
      states.forEach(state => Object.assign(state, { x: 0, y: 0, s: 1 }));
      gsap.set(layer, { opacity: 1, scale: 1 });
      renderGlyphs();
    };
    const play = () => {
      tweenRef.current?.kill();
      const size = fontSize();
      if (reveal === 'scale' || reveal === 'rise') {
        const start = reveal === 'scale' ? { x: 0, y: size * 0.1, s: 0 } : { x: 0, y: size * 1.15, s: 1 };
        tweenRef.current = gsap.fromTo(states, start, {
          x: 0, y: 0, s: 1, duration, stagger: index => (reveal === 'scale' ? index * stagger * 0.35 : (glyphs[index]?.wordIndex ?? 0) * stagger),
          ease: reveal === 'scale' ? 'expo.out' : 'power4.out', overwrite: 'auto', onUpdate: renderGlyphs
        });
      } else if (reveal === 'wipe') {
        const progress = { value: 100 };
        tweenRef.current = gsap.to(progress, {
          value: 0, duration, ease: 'power3.inOut',
          onUpdate: () => { layer.style.clipPath = `inset(0% ${progress.value}% 0% 0%)`; }
        });
      } else {
        tweenRef.current = gsap.fromTo(layer, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration, ease: 'power3.out' });
      }
    };
    if (reveal === 'none' || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      settle();
      return undefined;
    }
    if (trigger === 'hover') {
      settle();
      root.addEventListener('pointerenter', play);
      return () => {
        root.removeEventListener('pointerenter', play);
        tweenRef.current?.kill();
      };
    }
    if (trigger === 'view') {
      settle();
      if (reveal === 'scale') states.forEach(state => { state.y = fontSize() * 0.1; state.s = 0; });
      else if (reveal === 'rise') states.forEach(state => { state.y = fontSize() * 1.15; });
      renderGlyphs();
      const observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          play();
          observer.disconnect();
        }
      }, { threshold: 0.25 });
      observer.observe(root);
      return () => {
        observer.disconnect();
        tweenRef.current?.kill();
      };
    }
    play();
    return () => tweenRef.current?.kill();
  }, [reveal, trigger, duration, stagger, glyphs, renderGlyphs]);

  const Tag = tag;
  return (
    <Tag
      ref={rootRef}
      className={`masked-heading ${className}`.trim()}
      style={{ textAlign: align, fontWeight: weight, letterSpacing: `${tracking}em`, lineHeight, ...style }}
      {...rest}
    >
      <span ref={measureRef} className="masked-heading__measure">
        {words.map((word, index) => (
          <span key={`${word}-${index}`} ref={element => { wordRefs.current[index] = element; }} className="masked-heading__word">
            {word}
            <i ref={element => { baseRefs.current[index] = element; }} className="masked-heading__baseline" />
          </span>
        ))}
      </span>
      <svg className="masked-heading__defs" aria-hidden="true" focusable="false">
        <defs>
          <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
            {glyphs.map((glyph, index) => (
              <text key={index} ref={element => { glyphRefs.current[index] = element; }}>{glyph.char}</text>
            ))}
          </clipPath>
        </defs>
      </svg>
      <span ref={revealRef} className="masked-heading__reveal">
        <span ref={clipRef} className="masked-heading__clip" style={{ clipPath: `url(#${clipId})`, '--mh-spot-r': `${Math.max(1, spotlightRadius)}px` }}>
          <span ref={mediaRef} className="masked-heading__media">
            {mediaType === 'video' ? (
              <video className="masked-heading__source" src={src || undefined} poster={poster || undefined} autoPlay muted loop playsInline />
            ) : (
              <img className="masked-heading__source" src={src || undefined} alt="" draggable={false} />
            )}
          </span>
          {tint ? <span className="masked-heading__tint" style={{ background: tint }} /> : null}
          {spotlight ? (
            <span className="masked-heading__spot" style={{ background: `radial-gradient(circle ${spotlightRadius}px, transparent 20%, #000 100%)` }} />
          ) : null}
        </span>
      </span>
      {outline ? (
        <svg className="masked-heading__outline" aria-hidden="true" focusable="false" style={{ stroke: outlineColor || 'currentColor', strokeWidth: Math.max(0, outlineWidth) }}>
          {glyphs.map((glyph, index) => (
            <text key={index} ref={element => { outlineRefs.current[index] = element; }}>{glyph.char}</text>
          ))}
        </svg>
      ) : null}
    </Tag>
  );
}