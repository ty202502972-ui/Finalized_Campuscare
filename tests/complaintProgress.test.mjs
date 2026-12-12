import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getComplaintProgress,
  getComplaintStepTone,
} from '../src/complaintProgress.js';

test('active complaint statuses highlight the current workflow stage', () => {
  assert.deepEqual(getComplaintProgress('Submitted'), {
    steps: ['Submitted', 'Under Review', 'In Progress', 'Resolved'],
    progressIndex: 0,
    tone: 'blue',
  });
  assert.equal(getComplaintProgress('Under Review').progressIndex, 1);
  const inProgress = getComplaintProgress('In Progress');
  assert.equal(inProgress.progressIndex, 2);
  assert.equal(inProgress.tone, 'violet');

  const informationNeeded = getComplaintProgress('Need More Information');
  assert.equal(informationNeeded.steps[3], 'Need More Info');
  assert.equal(informationNeeded.progressIndex, 3);
  assert.equal(informationNeeded.tone, 'orange');

  assert.deepEqual(
    informationNeeded.steps.map(getComplaintStepTone),
    ['blue', 'amber', 'violet', 'orange'],
  );
});

test('terminal complaint statuses mark their outcome as the current final stage', () => {
  for (const [status, outcome, tone] of [
    ['Resolved', 'Resolved', 'emerald'],
    ['Rejected', 'Rejected', 'rose'],
    ['Withdrawn', 'Withdrawn', 'slate'],
    ['Closed', 'Closed', 'slate'],
  ]) {
    const progress = getComplaintProgress(status);
    assert.equal(progress.steps[3], outcome);
    assert.equal(progress.progressIndex, 3);
    assert.equal(progress.tone, tone);
  }
});
