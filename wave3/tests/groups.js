// The controls sit in groups that open over the side. This opens the right group for each click of a test, and closes it again.
module.exports = page => {
  const open = s => page.evaluate(s => W2.page.reveal(s), s).catch(() => false), shut = () => page.evaluate(() => W2.page.panel(null));
  for (const k of ['click', 'tap', 'fill', 'isVisible', 'isDisabled', 'innerText']) { const real = page[k].bind(page); page[k] = async (s, ...a) => { const inside = await open(s); try { return await real(s, ...a); } finally { if (inside) await shut(); } }; }
  return page;
};
