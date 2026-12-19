export const STANDARD_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export interface PlateCount {
  weight: number;
  count: number;
}

export interface BarbellPlateResult {
  barWeightKg: number;
  targetWeightKg: number;
  achievableWeightKg: number;
  exactMatch: boolean;
  isBelowBar: boolean;
  perSide: PlateCount[];
  label: string;
}

/**
 * Calculates exact standard Olympic barbell plates per side for a target weight.
 */
export const calculateBarbellPlates = (
  targetWeightKg: number,
  barWeightKg = 20,
  availablePlates: readonly number[] = STANDARD_PLATES_KG
): BarbellPlateResult => {
  const safeTarget = Number.isFinite(targetWeightKg) && targetWeightKg > 0 ? targetWeightKg : 0;
  const safeBar = Number.isFinite(barWeightKg) && barWeightKg > 0 ? barWeightKg : 20;

  if (safeTarget === 0) {
    return {
      barWeightKg: safeBar,
      targetWeightKg: 0,
      achievableWeightKg: 0,
      exactMatch: true,
      isBelowBar: true,
      perSide: [],
      label: 'No load specified',
    };
  }

  if (safeTarget < safeBar) {
    return {
      barWeightKg: safeBar,
      targetWeightKg: safeTarget,
      achievableWeightKg: safeTarget,
      exactMatch: true,
      isBelowBar: true,
      perSide: [],
      label: `${safeTarget}kg (lighter than ${safeBar}kg bar — use fixed bar/dumbbells)`,
    };
  }

  if (Math.abs(safeTarget - safeBar) < 0.01) {
    return {
      barWeightKg: safeBar,
      targetWeightKg: safeTarget,
      achievableWeightKg: safeBar,
      exactMatch: true,
      isBelowBar: false,
      perSide: [],
      label: `Empty ${safeBar}kg bar (0 plates/side)`,
    };
  }

  let remainingPerSide = (safeTarget - safeBar) / 2;
  const sortedPlates = [...availablePlates].sort((a, b) => b - a);
  const perSide: PlateCount[] = [];
  let loadedPerSide = 0;

  for (const plate of sortedPlates) {
    if (plate <= 0) continue;
    const count = Math.floor((remainingPerSide + 0.001) / plate);
    if (count > 0) {
      perSide.push({ weight: plate, count });
      loadedPerSide += count * plate;
      remainingPerSide = Math.max(0, Math.round((remainingPerSide - count * plate) * 100) / 100);
    }
  }

  const achievableWeightKg = Math.round((safeBar + loadedPerSide * 2) * 100) / 100;
  const exactMatch = Math.abs(achievableWeightKg - safeTarget) < 0.05;

  const plateSummary =
    perSide.length > 0
      ? perSide
          .map((p) => (p.count > 1 ? `${p.count}×${p.weight}` : `${p.weight}`))
          .join(' + ')
      : '0';

  const label = exactMatch
    ? `${safeBar}kg bar + ${plateSummary} kg / side`
    : `${safeBar}kg bar + ${plateSummary} kg / side (≈${achievableWeightKg}kg)`;

  return {
    barWeightKg: safeBar,
    targetWeightKg: safeTarget,
    achievableWeightKg,
    exactMatch,
    isBelowBar: false,
    perSide,
    label,
  };
};
