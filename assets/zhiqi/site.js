(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const html = document.documentElement;
  const theme = $('.theme');
  const nav = $('#menu');
  const menuButton = $('.burger');
  const sections = $$('#menu a').map(a => [a, $(a.hash)]);
  const isDark = () => html.dataset.theme === 'dark';
  html.classList.add('js');

  function themeIcon() {
    const label = isDark() ? 'Switch to light mode' : 'Switch to dark mode';
    theme.title = label;
    theme.setAttribute('aria-label', label);
    $('use',theme).setAttribute('href', isDark() ? '#sun' : '#moon');
  }
  themeIcon();
  theme.addEventListener('click', () => {
    html.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('zhiqi-theme', html.dataset.theme); } catch {}
    themeIcon();
  });

  function setMenu(open) {
    nav.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    $('path',menuButton).setAttribute('d', open ? 'M5 5l14 14M19 5 5 19' : 'M2 6h20M2 12h20M2 18h20');
  }
  menuButton.addEventListener('click', () => {
    setMenu(!nav.classList.contains('open'));
    if (nav.classList.contains('open')) $('a',nav).focus({preventScroll:true});
  });
  document.addEventListener('click', event => {
    if (!menuButton.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      setMenu(false); menuButton.focus();
    }
  });
  document.addEventListener('focusin', e => {
    if (!e.target.closest('.masthead')) setMenu(false);
  });
  function highlight() {
    const bottom = window.scrollY + window.innerHeight >= html.scrollHeight - 3;
    let active = sections[0][0];
    for (const [link, section] of sections) {
      if (bottom || section.getBoundingClientRect().top <= $('.masthead').offsetHeight + 55) active = link;
    }
    for (const [link] of sections) {
      if (link === active) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  }
  window.addEventListener('scroll', highlight, {passive:true});
  window.addEventListener('resize', highlight);
  window.addEventListener('load', highlight);
  highlight();

  const filters = $$('.filters button');
  const papers = $$('.paper');
  function filterPapers(selected) {
    let count = 0;
    for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === selected));
    for (const paper of papers) {
      paper.hidden = selected !== 'all' && selected !== paper.dataset.topic;
      if (!paper.hidden) count++;
    }
    $('#result-count').textContent = count + (count === 1 ? ' publication' : ' publications');
    highlight();
  }
  for (const button of filters) {
    button.addEventListener('click', () => filterPapers(button.dataset.filter));
  }
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.classList.contains('paper') && target.hidden) {
      filterPapers('all');
      target.scrollIntoView();
    }
  });

  // Reuse a single native dialog so focus returns to whichever paper opened it.
  const modal = $('#media-dialog');
  const media = $('#comparison');
  const cite = $('#citation');
  const illustration = $('#illustration');
  const clips = $$('video',media);
  const [original, enhanced] = clips;
  const seek = $('#seek');
  const play = $('#playback');
  const elapsed = $('#elapsed');
  let frame = 0;
  let playbackID = 0;
  function show(panel, heading) {
    for (const item of [media,cite,illustration]) item.hidden = item !== panel;
    $('#dialog-heading').textContent = heading;
    modal.showModal();
    modal.scrollTop = 0;
  }
  modal.addEventListener('click', event => {
    if (event.target !== modal) return;
    const bounds = modal.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) modal.close();
  });

  for (const link of $$('.diagram')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const fig = $('img', illustration);
      fig.src = link.href;
      fig.alt = $('img',link).alt;
      show(illustration, $('h3',link.closest('.paper')).textContent.split(':')[0]);
    });
  }
  for (const button of $$('.bib')) {
    button.addEventListener('click', () => {
      const paper = button.closest('.paper');
      $('code',cite).textContent = $('template',paper).content.textContent.trim();
      $('#copy-status').textContent = '';
      show(cite, 'BibTeX citation');
    });
  }
  $('#copy-bib').addEventListener('click', async () => {
    const code = $('code',cite);
    try {
      await navigator.clipboard.writeText(code.textContent);
      $('#copy-status').textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges(); selection.addRange(range);
      $('#copy-status').textContent = 'Selected. Press Ctrl+C or ⌘C to copy.';
    }
  });

  // Both clips are from the same example. Share the timeline and correct drift.
  function updateTime(seconds) {
    const duration = Number(seek.max);
    seek.value = seconds;
    elapsed.textContent = seconds.toFixed(1) + ' / ' + duration.toFixed(1) + ' s';
    seek.setAttribute('aria-valuetext',seconds.toFixed(1) + ' seconds');
  }
  function pause() {
    playbackID++;
    cancelAnimationFrame(frame);
    for (const clip of clips) clip.pause();
    play.textContent = original.ended ? 'Replay' : 'Play';
  }
  function tick() {
    if (original.ended || enhanced.ended) { pause(); return; }
    if (Math.abs(original.currentTime-enhanced.currentTime) > .12 && !enhanced.seeking) {
      enhanced.currentTime = original.currentTime;
    }
    updateTime(original.currentTime);
    frame = requestAnimationFrame(tick);
  }
  function jump(t) {
    for (const v of clips) v.currentTime = t;
    updateTime(t);
  }
  async function start() {
    const id = ++playbackID;
    if (original.ended || enhanced.ended || original.currentTime >= Number(seek.max)-.04) jump(0);
    play.textContent = 'Pause';
    try {
      await Promise.all(clips.map(v => v.play()));
      if (id === playbackID) tick();
    } catch {
      if (id === playbackID) {
        pause();
        if (clips.some(v => v.error)) {
          $('.note',media).textContent = 'This browser could not play the comparison. You can view the clips on the project page.';
          play.disabled = true;
        }
      }
    }
  }
  original.addEventListener('loadedmetadata', () => {
    seek.max = original.duration;
    updateTime(original.currentTime);
  });
  original.addEventListener('ended', () => {
    updateTime(original.duration); pause();
  });
  play.addEventListener('click', () => {
    if (original.paused) start(); else pause();
  });
  seek.addEventListener('input', () => jump(Number(seek.value)));
  $('.demo').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    show(media, 'PhyEvolve in action');
    jump(0);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) start();
  });
  modal.addEventListener('close', () => {
    if (!media.hidden) pause();
  });
})();
