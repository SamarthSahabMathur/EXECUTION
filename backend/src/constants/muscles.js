'use strict';

/**
 * muscles.js — Authoritative Single Source of Truth
 * 
 * Defines standard muscle keys, daily training mappings,
 * and a strict normalization layer to prevent system corruption.
 */

const MUSCLES = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'core', 'cns'
];

const DAY_MUSCLES = {
  push: ['chest', 'shoulders', 'triceps'],
  pull: ['back', 'biceps'],
  legs: ['legs'],
  upper: ['chest', 'back', 'shoulders', 'triceps', 'biceps'],
  lower: ['legs'],
  full: ['chest', 'back', 'shoulders', 'legs', 'core'],
  // Body Part Split Mapping
  chest: ['chest'],
  back: ['back'],
  shoulders: ['shoulders'],
  arms: ['biceps', 'triceps'],
  biceps: ['biceps'],
  triceps: ['triceps']
};

/**
 * Normalizes input muscle strings to canonical lowercase naming.
 * THROWS ERROR on unknown muscles to prevent data corruption.
 */
function normalizeMuscle(muscle) {
  if (!muscle) return null;

  const m = String(muscle).toLowerCase();

  const map = {
    chest: 'chest',
    back: 'back',
    shoulder: 'shoulders',
    shoulders: 'shoulders',
    arms: 'arms', // Will throw unless mapped to bicep/tricep in DB
    bicep: 'biceps',
    biceps: 'biceps',
    tricep: 'triceps',
    triceps: 'triceps',
    leg: 'legs',
    legs: 'legs',
    core: 'core'
  };

  const normalized = map[m] || m;

  if (!MUSCLES.includes(normalized)) {
    throw new Error(`[CRITICAL] Unknown muscle detected: "${muscle}". System prevents non-standard state injection.`);
  }

  return normalized;
}

module.exports = { MUSCLES, DAY_MUSCLES, normalizeMuscle };
