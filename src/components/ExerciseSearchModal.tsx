import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  BackHandler,
  View,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import AppleText from './ui/AppleText';
import { Colors, Shadows } from '../theme';
import { EXERCISES, ExerciseInfo } from '../utils/storage';
import { Search, X, Check, Timer, Dumbbell } from 'lucide-react-native';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: ExerciseInfo) => void;
  excludeIds?: string[];
}

const CATEGORIES = ['All', 'Push', 'Pull', 'Legs', 'Core'];

export const ExerciseSearchModal: React.FC<Props> = ({
  visible,
  onClose,
  onSelect,
  excludeIds = [],
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      const matchesCategory =
        selectedCategory === 'All' ||
        ex.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscle.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [search, selectedCategory]);

  const handleSelect = useCallback(
    (item: ExerciseInfo) => {
      if (excludeIds.includes(item.id)) return;
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
      onSelect(item);
      onClose();
    },
    [excludeIds, onSelect, onClose]
  );

  const renderItem = useCallback(
    ({ item }: { item: ExerciseInfo }) => {
      const isAdded = excludeIds.includes(item.id);
      return (
        <TouchableOpacity
          style={[styles.row, isAdded && styles.rowDisabled]}
          onPress={() => handleSelect(item)}
          disabled={isAdded}
          activeOpacity={0.65}
        >
          <View style={styles.iconWrap}>
            <Dumbbell size={18} color={isAdded ? '#AEAEB2' : Colors.primary} />
          </View>
          <View style={styles.infoCol}>
            <AppleText
              style={[styles.exerciseName, isAdded && styles.textDisabled]}
              numberOfLines={1}
            >
              {item.name}
            </AppleText>
            <View style={styles.tagsRow}>
              <View style={styles.tagBadge}>
                <AppleText style={styles.tagText}>{item.category}</AppleText>
              </View>
              <View style={[styles.tagBadge, styles.muscleBadge]}>
                <AppleText style={styles.muscleTagText}>{item.muscle}</AppleText>
              </View>
              {item.restTime ? (
                <View style={styles.restTag}>
                  <Timer size={11} color="#8E8E93" />
                  <AppleText style={styles.restText}>{item.restTime}s rest</AppleText>
                </View>
              ) : null}
            </View>
          </View>
          {isAdded ? (
            <View style={styles.addedBadge}>
              <Check size={14} color="#34C759" />
              <AppleText style={styles.addedText}>Added</AppleText>
            </View>
          ) : null}
        </TouchableOpacity>
      );
    },
    [excludeIds, handleSelect]
  );

  if (!visible) return null;

  return (
    <View
      style={[
        styles.container,
        {
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerSpacer} />
            <AppleText style={styles.headerTitle}>Add Exercise</AppleText>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <AppleText style={styles.closeText}>Done</AppleText>
            </TouchableOpacity>
          </View>

          {/* Search Box */}
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Search size={18} color="#8E8E93" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search exercises or muscles…"
                placeholderTextColor="#8E8E93"
                value={search}
                onChangeText={setSearch}
                clearButtonMode="while-editing"
                autoCorrect={false}
              />
              {search.length > 0 && Platform.OS !== 'ios' ? (
                <TouchableOpacity onPress={() => setSearch('')}>
                  <X size={16} color="#8E8E93" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Category Tabs */}
          <View style={styles.categoryRow}>
            {CATEGORIES.map((cat) => {
              const isActive = cat === selectedCategory;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  style={[styles.categoryPill, isActive && styles.categoryPillActive]}
                  activeOpacity={0.7}
                >
                  <AppleText
                    style={[
                      styles.categoryText,
                      isActive && styles.categoryTextActive,
                    ]}
                  >
                    {cat}
                  </AppleText>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Exercise List */}
          <FlatList
            data={filteredExercises}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.empty}>
                <AppleText style={styles.emptyTitle}>No exercises found</AppleText>
                <AppleText style={styles.emptySub}>
                  Try searching with different keywords
                </AppleText>
              </View>
            }
          />
        </KeyboardAvoidingView>
    </View>
  );
};

export default ExerciseSearchModal;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 24,
    backgroundColor: '#F2F2F7',
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  headerSpacer: {
    width: 48,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  closeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  closeText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.primary,
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFF',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EBEBF0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  categoryRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F2F2F7',
  },
  categoryPillActive: {
    backgroundColor: Colors.primary,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  categoryTextActive: {
    color: '#FFF',
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 14,
    borderRadius: 14,
    ...Shadows.sm,
  },
  rowDisabled: {
    opacity: 0.55,
    backgroundColor: '#F8F9FA',
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(0,122,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  infoCol: {
    flex: 1,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  textDisabled: {
    color: '#8E8E93',
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  tagBadge: {
    backgroundColor: '#F2F2F7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  muscleBadge: {
    backgroundColor: 'rgba(0,122,255,0.08)',
  },
  muscleTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primary,
  },
  restTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 2,
  },
  restText: {
    fontSize: 11,
    color: '#8E8E93',
  },
  addedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(52,199,89,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginLeft: 8,
  },
  addedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#34C759',
  },
  empty: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    color: '#AEAEB2',
  },
});
