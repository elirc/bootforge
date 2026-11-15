import selectorsCascade from './33-css-layout/selectors-cascade.mjs';
import boxModel from './33-css-layout/box-model.mjs';
import flexbox from './33-css-layout/flexbox.mjs';
import grid from './33-css-layout/grid.mjs';
import responsiveTokens from './33-css-layout/responsive-tokens.mjs';
import practiceLab from './33-css-layout/practice-lab.mjs';

export default {
  id: 'css-layout',
  order: 33,
  strict: true,
  track: 'frontend',
  title: 'CSS & Layout',
  description:
    'How browsers decide which styles apply and where boxes land: selector specificity, the cascade and inheritance, box model math, flexbox sizing, grid tracks and areas, media queries and fluid sizing, and design tokens. There is no browser here, so the code exercises are honest plain-JS simulations (a specificity calculator, a cascade resolver, flex and grid sizing algorithms, a media query matcher, a token resolver) that model the same rules the CSS specs define, simplified where noted.',
  modules: [selectorsCascade, boxModel, flexbox, grid, responsiveTokens, practiceLab],
};
