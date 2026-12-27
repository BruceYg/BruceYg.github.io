(() => {
  const theme = document.querySelector('.theme');
  const root = document.documentElement;
  theme.hidden = false;
  theme.setAttribute('aria-pressed', root.dataset.theme === 'dark');
  theme.addEventListener('click', () => {
    const dark = root.dataset.theme !== 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    theme.setAttribute('aria-pressed', dark);
    try { localStorage.setItem('blog-theme', root.dataset.theme); } catch (_) {}
  });

  const tools = document.querySelector('.tools');
  if (tools) {
    const input = tools.querySelector('input');
    const buttons = [...tools.querySelectorAll('button')];
    const picker = tools.querySelector('select');
    for (const button of buttons) {
      picker.add(new Option(button.textContent, button.dataset.topic));
    }
    const normalize = text => text.toLowerCase().replace(/[‑–—]/g, '-');
    const empty = document.querySelector('.no-results');
    const status = document.querySelector('[role="status"]');
    const posts = [...document.querySelectorAll('.entry')].map(node => {
      const tags = JSON.parse(node.dataset.tags);
      const text = normalize([node.textContent, node.dataset.paper, ...tags].join(' '));
      return { node, tags, text };
    });
    const url = new URL(location.href);
    const params = url.searchParams;
    let topic = buttons.find(b => b.dataset.topic === params.get('topic'))?.dataset.topic || '';
    input.value = params.get('q') || '';

    function filter() {
      const query = input.value.trim();
      const terms = normalize(query).split(/\s+/);
      let count = 0;
      for (const { node, tags, text } of posts) {
        node.hidden = (topic && !tags.includes(topic)) || !terms.every(term => text.includes(term));
        if (!node.hidden) count++;
      }
      buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.topic === topic));
      picker.value = topic;
      empty.hidden = count > 0;
      status.textContent = count + (count === 1 ? ' matching post' : ' matching posts');
      if (query) params.set('q', query);
      else params.delete('q');
      if (topic) params.set('topic', topic);
      else params.delete('topic');
      if (url.href !== location.href && location.protocol !== 'file:') {
        url.hash = '';
        history.replaceState(null, '', url);
      }
    }

    buttons.forEach(button => button.addEventListener('click', () => {
      topic = button.dataset.topic;
      filter();
    }));
    picker.addEventListener('change', () => {
      topic = picker.value;
      filter();
    });
    input.addEventListener('input', filter);
    empty.querySelector('button').addEventListener('click', () => {
      input.value = topic = '';
      filter();
      input.focus();
    });
    document.addEventListener('keydown', event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if (event.key === '/' && document.activeElement !== input) {
        event.preventDefault();
        input.focus();
      } else if (event.key === 'Escape' && document.activeElement === input) {
        event.preventDefault();
        if (!input.value) input.blur();
        input.value = '';
        filter();
      }
    });
    tools.hidden = false;
    filter();
  }

  const toc = document.querySelector('.toc');
  const headings = [...document.querySelectorAll('.prose h2[id]')];
  if (toc && headings.length > 1) {
    const details = toc.querySelector('details');
    const compact = window.matchMedia('(max-width: 800px)');
    function updateLayout() {
      details.open = !compact.matches;
    }
    updateLayout();
    compact.addEventListener('change', updateLayout);
    const links = headings.map(heading => {
      const a = document.createElement('a');
      a.textContent = heading.textContent;
      a.href = '#' + encodeURIComponent(heading.id);
      a.addEventListener('click', () => {
        if (compact.matches) details.open = false;
      });
      details.append(a);
      return a;
    });
    toc.hidden = false;
    function highlight() {
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 1;
      const index = atBottom ? headings.length - 1 : headings.reduce((active, h, i) =>
        h.getBoundingClientRect().top < window.innerHeight * 0.28 ? i : active, 0);
      links.forEach((a, i) => {
        if (i === index) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }
    highlight();
    window.addEventListener('scroll', highlight, { passive: true });
    window.addEventListener('resize', highlight);
  }
})();
