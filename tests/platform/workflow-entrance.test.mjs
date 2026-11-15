import test from 'node:test';
import assert from 'node:assert/strict';
import {easeInOutExpo, workflowEntrancePose, workflowEntranceBandAngle} from '../../public/js/workflow-entrance.js';

test('workflow entrance uses the reference expo curve and settles flat', () => {
 assert.equal(easeInOutExpo(0), 0);
 assert.equal(easeInOutExpo(1), 1);
 assert.ok(Math.abs(easeInOutExpo(0.5) - 0.5) < 1e-12);
 for (const t of [0.1, 0.2, 0.35, 0.5, 0.7, 0.9]) assert.ok(Math.abs(easeInOutExpo(t) + easeInOutExpo(1 - t) - 1) < 1e-9);
 const height = 513;
 const start = workflowEntrancePose(0, height, 0);
 const mid = workflowEntrancePose(easeInOutExpo(0.5), height, 0);
 const end = workflowEntrancePose(1, height, 1);
 assert.ok(Math.abs(start.scale - 129 / height) < 1e-9);
 assert.equal(start.curl, 0);
 assert.equal(start.tilt, 0);
 assert.equal(end.scale, 1);
 assert.equal(end.curl, 0);
 assert.equal(end.shift, 0);
 assert.equal(end.tilt, 0);
 assert.equal(end.yaw, 0);
 assert.equal(end.depth, 0);
 assert.ok(mid.curl > 0.99);
 assert.ok(mid.scale > start.scale && mid.scale < 1);
 let previous = 0;
 for (let step = 0; step <= 20; step++) {
  const pose = workflowEntrancePose(step / 20, height, 0);
  assert.ok(pose.scale >= previous - 1e-9);
  previous = pose.scale;
 }
 const angles = Array.from({length: 10}, (_, index) => workflowEntranceBandAngle(1, index, 10));
 assert.ok(Math.abs(angles.reduce((sum, angle) => sum + angle, 0)) < 1e-6);
 assert.ok(angles[0] < -30 && angles.at(-1) > 30);
 assert.ok(Math.abs(angles[0]) > Math.abs(angles[4]));
});
