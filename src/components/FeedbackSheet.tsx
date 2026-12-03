import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MAX_MESSAGE } from '../core/feedback';
import { sendFeedback } from '../services/feedback';
import { C, R, S, themed } from '../theme';
import { Text, TextInput } from './Text';
import { Button, Chip } from './ui';

type Kind = 'bug' | 'idea' | 'other';
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const KINDS: ReadonlyArray<{ id: Kind; label: string; icon: IconName; placeholder: string }> = [
  { id: 'bug', label: 'Something broke', icon: 'bug-outline', placeholder: 'What happened? What were you doing just before?' },
  { id: 'idea', label: 'Idea', icon: 'lightbulb-on-outline', placeholder: 'What would make Pip Coach better for you?' },
  { id: 'other', label: 'Other', icon: 'message-text-outline', placeholder: 'Tell us anything' },
];

/**
 * Lets testers send feedback from inside the app. `where` says which screen it was sent from
 * (e.g. "workout:squat"), which helps reproduce bugs.
 */
export function FeedbackSheet({ visible, onClose, where, initialKind = 'bug' }: { visible: boolean; onClose: () => void; where?: string; initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'queued'>('idle');

  useEffect(() => {
    if (visible) {
      setKind(initialKind);
      setState('idle');
    }
  }, [visible, initialKind]);

  const close = () => {
    if (state === 'sent' || state === 'queued') {
      setText('');
      setRating(0);
    }
    onClose();
  };

  const send = async () => {
    if (!text.trim() || state === 'sending') return;
    setState('sending');
    const ok = await sendFeedback(kind, text, rating || undefined, where).catch(() => false);
    setState(ok ? 'sent' : 'queued');
  };

  const k = KINDS.find((x) => x.id === kind) ?? KINDS[0];
  const done = state === 'sent' || state === 'queued';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable style={s.backdrop} onPress={close} accessibilityLabel="Close" accessibilityRole="button" />
        <SafeAreaView edges={['bottom']} style={s.sheet}>
          <View style={s.grabber} />
          {done ? (
            <View style={s.done}>
              <MaterialCommunityIcons name={state === 'sent' ? 'check-circle' : 'cloud-upload-outline'} size={56} color={state === 'sent' ? C.good : C.link} />
              <Text style={s.title}>Thank you!</Text>
              <Text style={s.hint}>{state === 'sent' ? 'Your feedback was sent. It really helps make Pip Coach better.' : "You're offline, so it's saved on your phone and will be sent automatically next time you're online."}</Text>
              <Button label="Done" icon="check" onPress={close} />
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ gap: S.md }} keyboardShouldPersistTaps="handled">
              <Text style={s.title}>Send feedback</Text>
              <View style={s.row}>
                {KINDS.map((x) => (
                  <Chip key={x.id} label={x.label} icon={x.icon} selected={kind === x.id} onPress={() => setKind(x.id)} accessibilityLabel={`Feedback type: ${x.label}`} />
                ))}
              </View>
              <View style={{ gap: 6 }}>
                <Text style={s.label}>How is Pip Coach so far? (optional)</Text>
                <View style={s.stars}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable key={n} onPress={() => setRating(rating === n ? 0 : n)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} accessibilityState={{ selected: rating >= n }}>
                      <MaterialCommunityIcons name={rating >= n ? 'star' : 'star-outline'} size={34} color={rating >= n ? C.lemonInk : C.muted} />
                    </Pressable>
                  ))}
                </View>
              </View>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={k.placeholder}
                placeholderTextColor={C.muted}
                multiline
                maxLength={MAX_MESSAGE}
                style={s.input}
                textAlignVertical="top"
                accessibilityLabel="Your feedback"
              />
              <Text style={s.note}>Sent with the app version and phone model. No photos, video or body data.</Text>
              <Button label={state === 'sending' ? 'Sending…' : 'Send'} icon="send" onPress={send} disabled={!text.trim() || state === 'sending'} />
            </ScrollView>
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = themed(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(12,8,36,0.45)' },
    sheet: { backgroundColor: C.panel, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, paddingHorizontal: S.lg, paddingBottom: S.lg, maxHeight: '90%' },
    grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: C.line, marginVertical: 10 },
    title: { color: C.text, fontSize: 20, fontWeight: '900' },
    label: { color: C.text, fontSize: 14, fontWeight: '800' },
    hint: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    stars: { flexDirection: 'row', gap: 6 },
    input: { minHeight: 120, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, color: C.text, fontSize: 15, padding: S.md },
    note: { color: C.muted, fontSize: 12, lineHeight: 17 },
    done: { alignItems: 'center', gap: S.md, paddingVertical: S.lg },
  }),
);
