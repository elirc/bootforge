import streamsBackpressure from './41-files-streams/streams-backpressure.mjs';
import transforms from './41-files-streams/transforms.mjs';
import multipartUploads from './41-files-streams/multipart-uploads.mjs';
import storageHashing from './41-files-streams/storage-hashing.mjs';
import rangesMetadata from './41-files-streams/ranges-metadata.mjs';
import practiceLab from './41-files-streams/practice-lab.mjs';
import { applyCoreShape } from './41-files-streams/core-shape.mjs';

export default applyCoreShape({
  id: 'files-streams',
  order: 41,
  track: 'backend',
  title: 'Files, Uploads & Streams',
  description:
    'Go past stream basics: real node:stream Readables, Writables, and Transforms with backpressure and pipeline(), a streaming CSV parser, multipart/form-data parsing, upload validation by size and magic bytes, content-addressed storage with SHA-256, HTTP range requests, and reading untrusted binary headers with bounds checks and a pixel budget. Everything runs in memory: streams are built from arrays and generators, and files are Buffers, so no exercise touches a real file system.',
  modules: [streamsBackpressure, transforms, multipartUploads, storageHashing, rangesMetadata, practiceLab],
});
