# Design System Rules (Developer Constitution)

This document outlines the strict architectural rules for the "Execution" platform. Following these rules ensures a production-grade, 10/10 UI system that survives scale.

## 🧱 Layer 1: Layout & Spacing
Spacing must ONLY use predefined tokens. Raw numbers (except 0) are strictly prohibited for spacing properties.

### Properties Affected:
- `margin`, `marginTop`, `marginBottom`, etc.
- `padding`, `paddingTop`, `paddingBottom`, etc.
- `gap`, `rowGap`, `columnGap`

### Rules:
- **DO** use semantic tokens: `useLayout('cardGap')` or `Spacing.sectionGap`.
- **DON'T** use raw numbers: `marginTop: 18` ❌.
- **DON'T** use arithmetic on tokens: `Spacing.md + 4` ❌.

---

## 🎬 Layer 2: Motion & Interaction
All UI animations must be deterministic and centralized.

### Rules:
- **DO** use the `animateTo()` utility from `theme`.
- **DON'T** import `withSpring` or `withTiming` directly from `react-native-reanimated` ❌.
- **DO** use `PressableCard` or `AppleButton` for tactile feedback.

---

## 🎨 Layer 3: Styling & Components
Direct usage of React Native primitives is discouraged in favor of styled system components.

### Rules:
- **DO** use `createAppStyles` instead of `StyleSheet.create`.
- **DO** use `AppleText` instead of `Text`.
- **DO** use `Icon` component instead of emojis or raw SVGs.

---

## 🚫 Common Violations & Corrections

### Spacing
❌ `style={{ marginTop: 18 }}`  
✅ `style={{ marginTop: Spacing.md }}` (if 16 is closest) or `useLayout('sectionGap')`

### Motion
❌ `progress.value = withSpring(1);`  
✅ `progress.value = animateTo(1);`

### Components
❌ `<Text>Hello</Text>`  
✅ `<AppleText>Hello</AppleText>`

---

## ⚖️ Governance
These rules are enforced via:
1. **CI Linting**: `npm run lint:design` fails on raw imports.
2. **Runtime Auditor**: `createAppStyles` throws errors in `__DEV__` for spacing violations.
3. **Static Analysis**: Build-time grep checks for banned patterns.
