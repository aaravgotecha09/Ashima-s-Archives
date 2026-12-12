import React, { useState } from 'react';
import { Alert, Modal, ScrollView, Text, View } from 'react-native';
import { useStore } from '../app/AppContext';
import * as repo from '../db/repo';
import { Btn, Field, H } from './ui';

export function ShelfManager(props: { visible: boolean; onClose: () => void }): React.JSX.Element {
  const { theme: t, db, shelves, shelfBooks, reload } = useStore();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const create = async (): Promise<void> => {
    if (!name.trim()) return;
    await repo.createShelf(db, name);
    setName('');
    await reload();
  };
  const rename = async (id: string): Promise<void> => {
    if (editName.trim()) await repo.renameShelf(db, id, editName);
    setEditing(null);
    await reload();
  };
  const del = (id: string, n: string): void => {
    Alert.alert('Delete shelf?', `"${n}" will be removed. The books on it stay in your library.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await repo.deleteShelf(db, id); await reload(); } },
    ]);
  };

  return (
    <Modal visible={props.visible} animationType="slide" transparent onRequestClose={props.onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: t.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '80%', padding: 18 }}>
          <H size={22}>Custom shelves</H>
          <Field label="New shelf name" value={name} onChangeText={setName} placeholder="e.g. Rainy day reads" onSubmitEditing={create} />
          <Btn label="Create shelf" onPress={create} disabled={!name.trim()} />
          <ScrollView style={{ marginTop: 14 }} keyboardShouldPersistTaps="handled">
            {shelves.length === 0 && <Text style={{ color: t.textMuted }}>You have no custom shelves yet.</Text>}
            {shelves.map(s => (
              <View key={s.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.woodDark }}>
                {editing === s.id ? (
                  <>
                    <Field label="Shelf name" value={editName} onChangeText={setEditName} />
                    <View style={{ flexDirection: 'row' }}>
                      <Btn label="Cancel" kind="ghost" onPress={() => setEditing(null)} style={{ flex: 1, marginRight: 8 }} />
                      <Btn label="Save" onPress={() => rename(s.id)} style={{ flex: 1 }} />
                    </View>
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.text, fontSize: 16 }}>{s.name}</Text>
                      <Text style={{ color: t.textMuted, fontSize: 12 }}>{shelfBooks.filter(x => x.shelfId === s.id).length} books</Text>
                    </View>
                    <Btn label="Rename" kind="ghost" onPress={() => { setEditing(s.id); setEditName(s.name); }} style={{ marginRight: 8 }} />
                    <Btn label="Delete" kind="danger" onPress={() => del(s.id, s.name)} />
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
          <Btn label="Done" kind="ghost" onPress={props.onClose} style={{ marginTop: 14 }} />
        </View>
      </View>
    </Modal>
  );
}
