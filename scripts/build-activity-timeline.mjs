// Extract the original Magazine Timeline motion constants and easing from the supplied source.
import fs from 'node:fs';
import {build} from 'esbuild';

const original='vendor/magazine-timeline/';
const data=fs.readFileSync(original+'data.ts','utf8');
const engine=fs.readFileSync(original+'engine.ts','utf8');
const shell=fs.readFileSync(original+'TimelineShell.tsx','utf8');
const physics=data.match(/export const MT_PHYSICS = \{[\s\S]*?\} as const;/)[0];
const easing=engine.slice(engine.indexOf('function damp('),engine.indexOf('function wrap('));
const scramble=shell.slice(shell.indexOf('function scrambleTo('),shell.indexOf('\nfunction PlayIcon'));
await build({
 stdin:{contents:[physics,'export '+easing,'const CHARS="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";','export '+scramble].join('\n'),loader:'ts'},
 outfile:'public/js/activity-timeline-physics.js',format:'esm',target:'safari15',
 banner:{js:'// Generated from vendor/magazine-timeline by scripts/build-activity-timeline.mjs.'}
});
