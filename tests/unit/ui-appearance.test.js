// tests/unit/ui-appearance.test.js — the look settings become attributes on the root element. [P1-15]
CT.define('tests/unit/ui-appearance.test', ['ui/appearance', 'store/schema'], function (appearance, schema) {
  function root() {
    var r = { attrs: {}, vars: {} };
    r.setAttribute = function (k, v) { r.attrs[k] = v; };
    r.style = { setProperty: function (k, v) { r.vars[k] = v; }, removeProperty: function (k) { delete r.vars[k]; } };
    return r;
  }
  return {
    suite: 'ui-appearance',
    env: 'any',
    cases: [
      { name: 'defaults are the light look at automatic size', run: function (t) {
        var r = root();
        appearance.apply(schema.defaultSettings(), r);
        t.equal(r.attrs['data-terminal'], 'light');
        t.equal(r.attrs['data-canvas'], 'white');
        t.equal(r.attrs['data-showportlabels'], 'on');
        t.ok(!('--term-size' in r.vars), 'no size override');
      } },
      { name: 'choices apply and unknown saved values fall back', run: function (t) {
        var r = root();
        appearance.apply({ terminalTheme: 'dark', terminalFontSize: '19', canvasBackground: 'nonsense', showLinkLights: false }, r);
        t.equal(r.attrs['data-terminal'], 'dark');
        t.equal(r.vars['--term-size'], '19px');
        t.equal(r.attrs['data-canvas'], 'white');
        t.equal(r.attrs['data-showlinklights'], 'off');
      } }
    ]
  };
});
