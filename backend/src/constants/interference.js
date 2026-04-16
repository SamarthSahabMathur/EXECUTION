'use strict';

/**
 * interference.js — The Biological Overlap Matrix
 * 
 * Defines how training one primary group propagates fatigue to secondary groups.
 * Scale: 0.0 to 1.0 (multiplier of the primary load).
 */

const INTERFERENCE_MATRIX = {
  chest: {
    shoulders: 0.40, // Front delts are prime movers in all presses
    triceps:   0.35, // Lockout interference
  },
  back: {
    biceps:    0.40, // Elbow flexor involvement in rows/pulls
    shoulders: 0.30, // Calibrated: Significant rear delt overlap (Phase 16)
    core:      0.15, // Spinal stability cost
  },
  shoulders: {
    triceps:   0.30, // Overhead press lockout
    chest:     0.15, // Upper pec involvement
  },
  legs: {
    core:      0.25, // High systemic and stabilization cost
    back:      0.25, // Calibrated: Heavy spinal load in squats/deadlifts
    cns:       0.50, // Calibrated: Neurological tax of heavy leg compounds (Phase 17)
  },
  upper: {
    systemic:  0.35, // TORSO volume tax (Phase 17)
  },
  biceps: {
    back:      0.05, // Minimal (mostly isolation)
  },
  triceps: {
    shoulders: 0.05, // Minimal
    chest:     0.05, // Minimal
  },
  core: {
    back:      0.10, // Spinal alignment overlap
  }
};

module.exports = { INTERFERENCE_MATRIX };
