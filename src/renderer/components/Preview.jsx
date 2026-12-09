import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FORMATS } from '../../shared/style.js';
import { computeLayout } from '../../shared/layout.js';
import { drawCover, drawStageBackground, drawLyrics, drawCoverImage, logoRect } from '../../shared/draw.js';
import { measure, mediaUrl, assetPath, loadImage } from '../lib.js';

export function useLogo(variant) {
  const [img, setImg] = useState(null);
  useEffect(() => {
    loadImage(mediaUrl(assetPath('brand', variant === 'isotipo' ? 'isotipo.png' : 'logo-vertical.png'))).then(setImg);
  }, [variant]);
  return img;
}

export default function Preview({ project, player, fmt }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const [bgImg, setBgImg] = useState(null);
  const { w: W, h: H } = FORMATS[fmt];
  const st = project.style;
  const logo = useLogo(st.logo.variant);
  const coverLogo = useLogo('vertical');

  const layout = useMemo(() => computeLayout(project, fmt, measure), [project.lines, project.style, fmt]); // eslint-disable-line

  // capas fijas pre-dibujadas
  const stage = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    drawStageBackground(c.getContext('2d'), W, H);
    return c;
  }, [W, H]);
  const cover = useMemo(() => {
    if (!st.cover.enabled || !coverLogo) return null;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    drawCover(c.getContext('2d'), W, H, { title: project.title, artist: project.artist, logo: coverLogo });
    return c;
  }, [W, H, project.title, project.artist, coverLogo, st.cover.enabled]);

  const bgPath = project.media.background;
  const bgType = bgPath ? project.media.bgType : 'brand';
  useEffect(() => {
    setBgImg(null);
    if (bgType === 'image') loadImage(mediaUrl(bgPath)).then(setBgImg).catch(() => {});
  }, [bgPath, bgType]);

  useEffect(() => {
    let raf;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const wrap = wrapRef.current;
      if (!wrap) return;
      // tamano visible manteniendo proporcion
      const maxW = wrap.clientWidth;
      const maxH = wrap.clientHeight;
      const k = Math.min(maxW / W, maxH / H);
      const cw = Math.floor(W * k);
      const chh = Math.floor(H * k);
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(chh * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(chh * dpr);
        canvas.style.width = `${cw}px`;
        canvas.style.height = `${chh}px`;
      }
      const s = (cw * dpr) / W;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      const t = player.time;
      // fondo
      const v = videoRef.current;
      if (bgType === 'video' && v && v.readyState >= 2) {
        const dur = v.duration || 1;
        const want = ((project.media.bgStart || 0) + t) % dur;
        if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
        if (player.playing && v.paused) v.play().catch(() => {});
        if (!player.playing && !v.paused) v.pause();
        v.playbackRate = player.rate;
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        drawCoverImage(ctx, v, W, H);
        ctx.fillStyle = `rgba(0,0,0,${st.background.darken})`; ctx.fillRect(0, 0, W, H);
      } else if (bgType === 'image' && bgImg) {
        drawCoverImage(ctx, bgImg, W, H);
        ctx.fillStyle = `rgba(0,0,0,${st.background.darken})`; ctx.fillRect(0, 0, W, H);
      } else {
        ctx.drawImage(stage, 0, 0);
      }
      if (st.logo.enabled && logo) {
        const r = logoRect(W, H, logo, st);
        ctx.drawImage(logo, r.x, r.y, r.w, r.h);
      }
      drawLyrics(ctx, layout, t, st);
      if (cover && t < st.cover.duration) {
        ctx.globalAlpha = Math.min(1, (st.cover.duration - t) / 0.5);
        ctx.drawImage(cover, 0, 0);
        ctx.globalAlpha = 1;
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [layout, stage, cover, logo, bgType, bgImg, player, W, H, st, project.media.bgStart]);

  return (
    <div className="preview" ref={wrapRef}>
      <canvas ref={canvasRef} />
      {bgType === 'video' && <video ref={videoRef} src={mediaUrl(bgPath)} muted loop playsInline style={{ display: 'none' }} />}
    </div>
  );
}
