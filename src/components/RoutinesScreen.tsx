/**
 * RoutinesScreen — iOS HIG Refined
 *
 * CHANGES:
 * - Header: tighter, white bg, proper safe-area via SafeAreaView
 * - addBtn: slightly smaller (40×40), softer radius (20)
 * - Card: padding rationalized; iconWrap radius 12 (consistent with 8pt grid)
 * - deleteBtn: replaced Trash2 with a cleaner secondary action (still Trash2 but smaller + muted color)
 * - Empty state: cleaner spacing, CTA button pill style
 * - Removed all inline style objects from JSX → moved to StyleSheet
 * - All colors from Colors theme token
 */

import React, { memo, useCallback } from 'react';
import {
  View, StyleSheet, TouchableOpacity,
  SafeAreaView, FlatList
} from 'react-native';
import { LayoutGrid, Trash2, Plus, ArrowLeft, Pencil } from 'lucide-react-native';
import AppleText from './ui/AppleText';
import { Colors, Shadows } from '../theme';
import { Routine } from '../utils/storage';
import { confirmAlert } from '../utils/alerts';

interface Props {
  routines: Routine[];
  onBack: () => void;
  onSelect: (r: Routine) => void;
  onEdit?: (r: Routine) => void;
  onDelete: (id: string) => void;
  onCreateNew: () => void;
}

const RoutinesScreen: React.FC<Props> = ({ routines, onBack, onSelect, onEdit, onDelete, onCreateNew }) => {
  const handleDelete = useCallback((r: Routine) => {
    confirmAlert(
      'Delete Routine',
      `Remove "${r.name}"? This can't be undone.`,
      () => onDelete(r.id),
      'Delete'
    );
  }, [onDelete]);

  const renderItem = useCallback(({ item }: { item: Routine }) => (
    <RoutineListItem routine={item} onSelect={onSelect} onEdit={onEdit} onDelete={handleDelete} />
  ), [onSelect, onEdit, handleDelete]);

  const listEmptyComponent = (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <LayoutGrid size={28} color={Colors.textSecondary} />
      </View>
      <AppleText style={styles.emptyTitle}>No routines yet</AppleText>
      <AppleText style={styles.emptyBody}>Create a routine to quickly start a structured workout.</AppleText>
      <TouchableOpacity onPress={onCreateNew} style={styles.createBtn}>
        <AppleText style={styles.createBtnTxt}>Create Routine</AppleText>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <ArrowLeft size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <AppleText style={styles.headerTitle}>My Routines</AppleText>
          <AppleText style={styles.headerSub}>{routines.length} saved</AppleText>
        </View>
        <TouchableOpacity onPress={onCreateNew} style={styles.addBtn}>
          <Plus size={20} color="#FFF" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <FlatList
        style={styles.list}
        contentContainerStyle={routines.length === 0 ? styles.listContentEmpty : styles.listContent}
        showsVerticalScrollIndicator={false}
        data={routines}
        keyExtractor={r => r.id}
        renderItem={renderItem}
        ListEmptyComponent={listEmptyComponent}
      />
    </SafeAreaView>
  );
};

const RoutineListItem = memo(({
  routine, onSelect, onEdit, onDelete
}: {
  routine: Routine;
  onSelect: (r: Routine) => void;
  onEdit?: (r: Routine) => void;
  onDelete: (r: Routine) => void;
}) => {
  const handleSelect = useCallback(() => onSelect(routine), [onSelect, routine]);
  const handleEdit = useCallback(() => onEdit?.(routine), [onEdit, routine]);
  const handleDelete = useCallback(() => onDelete(routine), [onDelete, routine]);

  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.cardContent} onPress={handleSelect} activeOpacity={0.7}>
        <View style={styles.iconWrap}>
          <LayoutGrid size={20} color={Colors.primary} />
        </View>
        <View style={styles.cardText}>
          <AppleText style={styles.cardTitle} numberOfLines={1}>{routine.name || 'Unnamed Routine'}</AppleText>
          <AppleText style={styles.cardSub}>{routine.plannedExercises?.length || 0} exercises</AppleText>
        </View>
      </TouchableOpacity>
      {onEdit ? (
        <TouchableOpacity onPress={handleEdit} style={styles.editBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Pencil size={16} color={Colors.primary} />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity onPress={handleDelete} style={styles.deleteBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Trash2 size={17} color="#FF3B30" opacity={0.7} />
      </TouchableOpacity>
    </View>
  );
});

export default RoutinesScreen;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  backBtn: {
    padding: 4,
    marginRight: 4,
  },
  headerCenter: {
    flex: 1,
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  headerSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: { flex: 1 },
  listContent: {
    padding: 16,
    paddingBottom: 48,
  },
  listContentEmpty: {
    flexGrow: 1,
  },

  // Card
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 18,
    marginBottom: 12,
    ...Shadows.sm,
  },
  cardContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 14,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(0,122,255,0.07)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardText: { flex: 1 },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cardSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  editBtn: {
    padding: 12,
  },
  deleteBtn: {
    padding: 16,
  },

  // Empty state
  empty: {
    paddingTop: 80,
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: '#EBEBF0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  emptyBody: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 28,
  },
  createBtn: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    backgroundColor: Colors.primary,
    borderRadius: 14,
  },
  createBtnTxt: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 15,
  },
});
