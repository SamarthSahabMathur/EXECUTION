import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AppleText from '../ui/AppleText';
import AppleButton from '../ui/AppleButton';
import { Colors } from '../../theme';
import {
  CustomFoodInput,
  FOOD_CATEGORIES,
  FoodCategory,
  FoodItem,
  PrepState,
  PreparationMethod,
  ServingUnit,
  validateCustomFoodInput,
} from '../../utils/nutritionCalculator';
import { X } from 'lucide-react-native';

interface Props {
  visible: boolean;
  editingFood?: FoodItem | null;
  onClose: () => void;
  onSave: (input: CustomFoodInput) => Promise<{ error?: string }>;
}

const SERVING_UNITS: ServingUnit[] = ['g', 'ml', 'piece', 'scoop', 'serving'];
const PREP_STATES: PrepState[] = ['ready', 'raw', 'cooked', 'dry'];
const PREP_METHODS: PreparationMethod[] = ['ready', 'raw', 'cooked', 'dry', 'hydrated', 'packaged'];

export const CustomFoodModal: React.FC<Props> = ({
  visible,
  editingFood,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('Protein');
  const [prepState, setPrepState] = useState<PrepState>('ready');
  const [prepMethod, setPrepMethod] = useState<PreparationMethod>('packaged');
  const [isEst, setIsEst] = useState(false);
  const [servingUnit, setServingUnit] = useState<ServingUnit>('g');
  const [refQty, setRefQty] = useState('100');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('0');
  const [fat, setFat] = useState('0');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isCustomizingPreloaded = !!editingFood && !editingFood.isCustom;

  useEffect(() => {
    if (!visible) return;
    if (editingFood) {
      setName(isCustomizingPreloaded ? `${editingFood.name} (Label)` : editingFood.name);
      setCategory(editingFood.category);
      setPrepState(editingFood.prepState);
      setPrepMethod(isCustomizingPreloaded ? 'packaged' : editingFood.preparationMethod || editingFood.prepState);
      setIsEst(false);
      setServingUnit(editingFood.servingUnit);
      setRefQty(String(editingFood.referenceQuantity));
      setCalories(String(editingFood.calories));
      setProtein(String(editingFood.protein));
      setCarbs(String(editingFood.carbs));
      setFat(String(editingFood.fat));
    } else {
      setName('');
      setCategory('Protein');
      setPrepState('ready');
      setPrepMethod('packaged');
      setIsEst(false);
      setServingUnit('g');
      setRefQty('100');
      setCalories('');
      setProtein('');
      setCarbs('0');
      setFat('0');
    }
    setErrorMsg(null);
  }, [visible, editingFood, isCustomizingPreloaded]);

  const handleUnitChange = (u: ServingUnit) => {
    setServingUnit(u);
    if (!editingFood) {
      setRefQty(u === 'g' || u === 'ml' ? '100' : '1');
    }
  };

  const handleSave = async () => {
    const input: CustomFoodInput = {
      id: editingFood?.isCustom ? editingFood.id : undefined,
      name,
      category,
      prepState,
      preparationMethod: prepMethod,
      source: 'Custom Label',
      isEstimated: isEst,
      servingUnit,
      referenceQuantity: parseFloat(refQty),
      calories: parseFloat(calories || '0'),
      protein: parseFloat(protein || '0'),
      carbs: parseFloat(carbs || '0'),
      fat: parseFloat(fat || '0'),
    };

    const check = validateCustomFoodInput(input);
    if (!check.valid) {
      setErrorMsg(check.error || 'Invalid food values.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    const res = await onSave(input);
    setSaving(false);

    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={st.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.flex}>
          <View style={st.header}>
            <AppleText style={st.headerTitle}>
              {editingFood?.isCustom
                ? 'Edit Custom Food'
                : editingFood
                ? 'Customize From Label'
                : 'Add Custom Food'}
            </AppleText>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <X size={22} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={st.scroll} contentContainerStyle={st.content} keyboardShouldPersistTaps="handled">
            {errorMsg ? (
              <View style={st.errorBox}>
                <AppleText style={st.errorTxt}>{errorMsg}</AppleText>
              </View>
            ) : null}

            <AppleText style={st.label}>FOOD NAME</AppleText>
            <TextInput
              style={st.input}
              placeholder="e.g. Homemade Besan Chilla"
              placeholderTextColor="#AEAEB2"
              value={name}
              onChangeText={setName}
            />

            <AppleText style={st.label}>CATEGORY</AppleText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.pillRow}>
              {FOOD_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[st.pill, category === cat && st.pillActive]}
                  onPress={() => setCategory(cat)}
                >
                  <AppleText style={[st.pillTxt, category === cat && st.pillTxtActive]}>{cat}</AppleText>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <AppleText style={st.label}>PREPARATION METHOD</AppleText>
            <View style={st.rowWrap}>
              {PREP_METHODS.map((pm) => (
                <TouchableOpacity
                  key={pm}
                  style={[st.pill, prepMethod === pm && st.pillActive]}
                  onPress={() => {
                    setPrepMethod(pm);
                    if (pm === 'raw' || pm === 'cooked' || pm === 'dry' || pm === 'ready') {
                      setPrepState(pm);
                    } else if (pm === 'hydrated') {
                      setPrepState('cooked');
                    } else {
                      setPrepState('ready');
                    }
                  }}
                >
                  <AppleText style={[st.pillTxt, prepMethod === pm && st.pillTxtActive]}>
                    {pm.toUpperCase()}
                  </AppleText>
                </TouchableOpacity>
              ))}
            </View>

            <AppleText style={st.label}>DATA ACCURACY</AppleText>
            <View style={st.rowWrap}>
              <TouchableOpacity
                style={[st.pill, !isEst && st.pillActive]}
                onPress={() => setIsEst(false)}
              >
                <AppleText style={[st.pillTxt, !isEst && st.pillTxtActive]}>
                  VERIFIED LABEL
                </AppleText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[st.pill, isEst && st.pillActive]}
                onPress={() => setIsEst(true)}
              >
                <AppleText style={[st.pillTxt, isEst && st.pillTxtActive]}>
                  APPROXIMATE (~EST)
                </AppleText>
              </TouchableOpacity>
            </View>

            <AppleText style={st.label}>SERVING UNIT & REFERENCE QUANTITY</AppleText>
            <View style={st.rowWrap}>
              {SERVING_UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[st.pill, servingUnit === u && st.pillActive]}
                  onPress={() => handleUnitChange(u)}
                >
                  <AppleText style={[st.pillTxt, servingUnit === u && st.pillTxtActive]}>{u}</AppleText>
                </TouchableOpacity>
              ))}
            </View>

            <View style={st.refRow}>
              <AppleText style={st.refPrefix}>Values per</AppleText>
              <TextInput
                style={st.refInput}
                keyboardType="decimal-pad"
                value={refQty}
                onChangeText={setRefQty}
                placeholder="100"
              />
              <AppleText style={st.refUnit}>{servingUnit}</AppleText>
            </View>

            <View style={st.macroGrid}>
              <View style={st.macroCol}>
                <AppleText style={st.label}>CALORIES (KCAL)</AppleText>
                <TextInput
                  style={st.input}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  value={calories}
                  onChangeText={setCalories}
                />
              </View>
              <View style={st.macroCol}>
                <AppleText style={st.label}>PROTEIN (G)</AppleText>
                <TextInput
                  style={st.input}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  value={protein}
                  onChangeText={setProtein}
                />
              </View>
              <View style={st.macroCol}>
                <AppleText style={st.label}>CARBS (G)</AppleText>
                <TextInput
                  style={st.input}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  value={carbs}
                  onChangeText={setCarbs}
                />
              </View>
              <View style={st.macroCol}>
                <AppleText style={st.label}>FAT (G)</AppleText>
                <TextInput
                  style={st.input}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  value={fat}
                  onChangeText={setFat}
                />
              </View>
            </View>

            <AppleButton
              title={saving ? 'Saving...' : editingFood ? 'Update Food' : 'Save Custom Food'}
              onPress={handleSave}
              disabled={saving}
              style={{ marginTop: 20 }}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const st = StyleSheet.create({ // @allow-raw-styles
  safe: { flex: 1, backgroundColor: '#F2F2F7' },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  errorBox: {
    backgroundColor: 'rgba(255,59,48,0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorTxt: { color: Colors.error, fontSize: 13, fontWeight: '600' },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.8,
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  pillRow: { gap: 8, paddingVertical: 4 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  pillActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  pillTxt: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  pillTxtActive: { color: '#FFF' },
  refRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF',
    padding: 12,
    borderRadius: 12,
    marginTop: 4,
  },
  refPrefix: { fontSize: 14, color: Colors.textSecondary, fontWeight: '500' },
  refInput: {
    width: 72,
    height: 36,
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  refUnit: { fontSize: 14, fontWeight: '700', color: Colors.primary },
  macroGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  macroCol: { width: '47%', flexGrow: 1 },
});
