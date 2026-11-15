import arrays from './02-arrays-objects/arrays.mjs';
import objects from './02-arrays-objects/objects.mjs';
import dataShaping from './02-arrays-objects/data-shaping.mjs';
import practiceLab from './02-arrays-objects/practice-lab.mjs';

export default {
  id: 'arrays-objects',
  strict: true,
  order: 2,
  title: 'Arrays & Objects',
  description:
    'Collections are the heart of CRUD data: arrays and objects, the methods that reshape them, and the lookup, transformation, and immutability patterns every webapp is built on.',
  modules: [arrays, objects, dataShaping, practiceLab],
};
