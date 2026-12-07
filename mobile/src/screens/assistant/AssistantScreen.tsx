import { themedStyles, usePreferences, useTheme, useTranslation } from '../../providers/AppPreferences';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { AuthIcon, type IconName } from '../../components/auth/AuthIcon';
import { AppScreen, type HeaderAction } from '../../components/main/AppScreen';
import { errorMessage } from '../../services/api';
import {
  answerAction,
  appendMessages,
  chatMessage,
  loadHistory,
  replyText,
  saveHistory,
  sendChat,
  tableOffer,
  type ChatMessage,
  type PendingAction,
  type TableOffer,
} from '../../services/assistant';
import { dateKey } from '../../services/scheduleDates';
import { useSpeechToText } from '../../services/speech';
import { ChatHistoryScreen } from './ChatHistoryScreen';
import type { ScheduleEvent } from '../../types/schedule';

type Translate = (message: string, values?: Record<string, string | number>) => string;

/** What Chronos AI says when the screen opens: a hello and the next thing on today's schedule. */
export function greeting(t: Translate, name: string, events: ScheduleEvent[] | null, now = new Date()) {
  const firstName = name.trim().split(/\s+/)[0];
  const hello = firstName ? t('Hi {name}!', { name: firstName }) : t('Hi!');
  if (!events) return `${hello} ${t('Want me to plan something or book a table?')}`;
  const today = dateKey(now);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const next = events
    .filter(event => event.date === today && event.endTime > time)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
  return next
    ? `${hello} ${t('Today you have {title} at {time}.', { title: next.title, time: next.startTime })}`
    : `${hello} ${t('Nothing else is on your schedule today. Want me to plan something or book a table?')}`;
}

// What Capy says once a confirmed action has run. The server only answers "Action completed".
function doneText(t: Translate, type: string) {
  switch (type) {
    case 'search_and_book_restaurant': return t('Booked! It’s in your schedule.');
    case 'create_event': return t('Done! It’s in your schedule.');
    case 'cancel_event':
    case 'cancel_booking': return t('Done! It’s cancelled.');
    default: return t('Done!');
  }
}

type Bubble = {
  text: string;
  mood: 'happy' | 'sorry';
  /** Waiting for the user's OK: shows "Not now" and "Confirm". */
  action?: PendingAction;
  /** After a booking or new event: shows "View in schedule". */
  viewSchedule?: boolean;
};

/** Talking to Chronos AI and the saved conversation (the last 30 messages, on this device). */
function useAssistantChat(account: string, onScheduleChanged: () => void) {
  const { t, locale } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  // The ref is what gets sent and saved; the state is the same list for the history screen to show.
  const history = useRef<ChatMessage[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const loaded = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    history.current = [];
    setMessages([]);
    loaded.current = loadHistory(account).then(saved => {
      if (!active) return;
      history.current = saved;
      setMessages(saved);
    });
    return () => {
      active = false;
    };
  }, [account]);

  // Saving happens here, not in a render, so a reply that arrives after leaving the tab is still kept.
  const record = useCallback((...added: ChatMessage[]) => {
    history.current = appendMessages(history.current, ...added);
    setMessages(history.current);
    void saveHistory(account, history.current);
  }, [account]);

  const send = useCallback(async (text: string) => {
    setBusy(true);
    try {
      await loaded.current;
      const reply = await sendChat(text, history.current);
      // A table on offer is told in one sentence built from its details (Figma 26), not the server's short reply.
      const offer = reply.pendingAction ? tableOffer(reply.pendingAction, locale) : null;
      const shown = offer ? offerSentence(t, offer) : replyText(reply);
      const summary = !offer && reply.pendingAction?.status === 'pending' ? reply.pendingAction.summary : '';
      record(chatMessage('user', text), chatMessage('assistant', summary ? `${shown}\n${summary}` : shown));
      setBubble({
        text: shown,
        // Suggestions come with the refusal for questions outside schedules and bookings.
        mood: reply.suggestions.length > 0 ? 'sorry' : 'happy',
        action: reply.pendingAction?.status === 'pending' ? reply.pendingAction : undefined,
      });
    } catch (reason) {
      setBubble({ text: t(errorMessage(reason)), mood: 'sorry' });
    } finally {
      setBusy(false);
    }
  }, [record, t, locale]);

  const answer = useCallback(async (action: PendingAction, confirm: boolean) => {
    setBusy(true);
    try {
      await answerAction(action.actionId, confirm);
      const text = confirm ? doneText(t, action.type) : t('Okay, I won’t do that.');
      record(chatMessage('user', t(confirm ? 'Confirm' : 'Not now')), chatMessage('assistant', text));
      if (confirm) onScheduleChanged();
      setBubble({ text, mood: 'happy', viewSchedule: confirm && (action.type === 'create_event' || action.type === 'search_and_book_restaurant') });
    } catch (reason) {
      setBubble({ text: t(errorMessage(reason)), mood: 'sorry' });
    } finally {
      setBusy(false);
    }
  }, [record, onScheduleChanged, t]);

  return { busy, bubble, messages, send, answer };
}

export function AssistantScreen({ account, keyboardVisible, menuAction, greetingText, onScheduleChanged, onViewSchedule, history }: {
  /** The signed-in email; each account has its own saved conversation. */
  account: string;
  keyboardVisible: boolean;
  menuAction: HeaderAction;
  greetingText: string;
  onScheduleChanged: () => void;
  onViewSchedule: () => void;
  /** Chat history is shown in place of Capy, so a reply still on its way isn't lost. */
  history?: { open: boolean; onOpen: () => void; back: HeaderAction };
}) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const { colors } = useTheme();
  const styles = useStyles();
  const chat = useAssistantChat(account, onScheduleChanged);
  const speech = useSpeechToText(preferences.language, chat.send);
  // Typing (Figma 23): the text box takes the place of the voice buttons, above the keyboard.
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');

  function talk() {
    setTyping(false);
    speech.clearError();
    void speech.start();
  }

  function type() {
    if (speech.listening) speech.cancel();
    speech.clearError();
    setTyping(true);
  }

  function sendDraft() {
    const text = draft.trim();
    if (!text || chat.busy) return;
    setDraft('');
    void chat.send(text);
  }

  const state = speech.listening ? 'listening' : chat.busy ? 'thinking' : 'ready';
  // A speech error shows until the next tap on the mic; it isn't copied into the chat's bubble,
  // because an effect doing that re-ran on every render (t changes each time) and looped forever.
  const bubble: Bubble = speech.error
    ? { text: t(speech.error), mood: 'sorry' }
    : chat.bubble ?? { text: greetingText, mood: 'happy' };
  const capy = state === 'listening'
    ? require('../../../assets/images/capy-surprised.png')
    : state === 'ready' && bubble.mood === 'sorry'
      ? require('../../../assets/images/capy-sorry.png')
      : require('../../../assets/images/capy-happy.png');
  const hasButtons = state === 'ready' && Boolean(bubble.action || bubble.viewSchedule);
  const keyboardOpen = typing && keyboardVisible;

  if (history?.open) return <ChatHistoryScreen messages={chat.messages} back={history.back} />;

  return (
    <AppScreen title={t('Chronos AI')} left={menuAction} showProfile fill startAtEnd avoidKeyboard footer={typing && (
      <ChatInput value={draft} onChange={setDraft} onSend={sendDraft} onTalk={talk} thinking={chat.busy}
        // Closing the keyboard with nothing typed goes back to the voice buttons.
        onBlur={() => !draft.trim() && setTyping(false)} />
    )}>
      {!keyboardOpen && <View style={styles.spacer} />}
      <View style={styles.stage}>
        <SpeechBubble wide={state === 'ready' && (hasButtons || bubble.text.length > 90)}>
          {state === 'listening' && <Text style={styles.message}>{t('I’m listening…')}</Text>}
          {state === 'thinking' && <ThinkingDots />}
          {state === 'ready' && (
            <View style={styles.reply}>
              <Text style={styles.message} accessibilityLiveRegion="polite">{bubble.text}</Text>
              {bubble.action && !tableOffer(bubble.action) && bubble.action.summary
                ? <Text style={styles.summary}>{bubble.action.summary}</Text> : null}
              {bubble.action && (
                <View style={styles.actions}>
                  <BubbleButton label="Not now" outline onPress={() => bubble.action && chat.answer(bubble.action, false)} />
                  <BubbleButton label="Confirm" onPress={() => bubble.action && chat.answer(bubble.action, true)} />
                </View>
              )}
              {bubble.viewSchedule && <BubbleButton label="View in schedule" onPress={onViewSchedule} />}
            </View>
          )}
        </SpeechBubble>
        <View style={styles.companion}>
          <View style={styles.halo} />
          <Image source={capy} accessible={false} style={styles.capy} />
        </View>
      </View>
      {!keyboardOpen && <View style={styles.gap} />}
      {!typing && <View style={styles.dock}>
        {state === 'listening' ? (
          <View style={styles.controls}>
            <DockButton icon="x" label="Cancel" onPress={speech.cancel} />
            <View style={styles.voice}>
              <Pulse />
              <Pressable accessibilityRole="button" accessibilityLabel={t('Stop and send')} onPress={speech.stop}
                style={({ pressed }) => [styles.talk, pressed && styles.pressed]}>
                <AuthIcon name="stop" size={30} tint={colors.onDark} />
              </Pressable>
            </View>
            <DockButton icon="keyboard" label="Type a message" onPress={type} />
          </View>
        ) : (
          <View style={styles.controls}>
            <DockButton icon="keyboard" label="Type a message" onPress={type} />
            <View style={styles.voice}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Talk to Chronos AI')}
                accessibilityState={{ disabled: state === 'thinking' }} disabled={state === 'thinking'} onPress={talk}
                style={({ pressed }) => [styles.talk, state === 'thinking' && styles.talkThinking, pressed && styles.pressed]}>
                <AuthIcon name="mic" size={30} tint={state === 'thinking' ? colors.onPeach : colors.onDark} />
              </Pressable>
            </View>
            <DockButton icon="clock" label="Chat history" onPress={history?.onOpen} />
          </View>
        )}
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.hint}>
          {t(state === 'listening' ? 'Listening… tap to send' : state === 'thinking' ? 'Capy is thinking…' : chat.bubble ? 'Tap to reply' : 'Tap to talk')}
        </Text>
      </View>}
    </AppScreen>
  );
}

/** Figma "Chat Input": the send button sits inside the box; with nothing typed it's a mic instead. */
function ChatInput({ value, onChange, onSend, onTalk, onBlur, thinking }: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  onTalk: () => void;
  onBlur: () => void;
  thinking: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const input = useRef<TextInputInstance>(null);
  const hasText = value.trim().length > 0;
  const talkInstead = !hasText && !thinking;
  function send() {
    onSend();
    // In a browser, clicking the button takes the focus away from the box; give it back.
    input.current?.focus();
  }
  return (
    <View style={styles.inputBox}>
      <TextInput ref={input} autoFocus value={value} onChangeText={onChange} onBlur={onBlur} onSubmitEditing={onSend}
        // Keep the keyboard up after sending, so the next message can be typed straight away.
        // (submitBehavior on phones; the web version only knows blurOnSubmit.)
        submitBehavior="submit" blurOnSubmit={false} returnKeyType="send" enablesReturnKeyAutomatically
        placeholder={t(thinking ? 'Capy is thinking…' : 'Ask Capy anything…')} placeholderTextColor={colors.muted}
        accessibilityLabel={t('Message Chronos AI')} style={styles.inputText} />
      <Pressable accessibilityRole="button" accessibilityLabel={t(talkInstead ? 'Talk to Chronos AI' : 'Send')}
        accessibilityState={{ disabled: thinking }} disabled={thinking} onPress={talkInstead ? onTalk : send}
        style={({ pressed }) => [styles.inputButton, thinking && styles.talkThinking, pressed && styles.pressed]}>
        <AuthIcon name={talkInstead ? 'mic' : 'send'} size={22} tint={thinking ? colors.onPeach : colors.onDark} />
      </Pressable>
    </View>
  );
}

function DockButton({ icon, label, onPress }: { icon: IconName; label: string; onPress?: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} accessibilityState={{ disabled: !onPress }}
      disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.dockButton, pressed && styles.pressed]}>
      <AuthIcon name={icon} size={22} />
    </Pressable>
  );
}

/**
 * "Found one! Sorn has a riverside table for 4 tomorrow at 19:30. Shall I book it?"
 * The special request, if any, is repeated back before the question.
 */
function offerSentence(t: Translate, offer: TableOffer, now = new Date()) {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const day = offer.start && dateKey(offer.start);
  const when = day === dateKey(now) ? t('today') : day === dateKey(tomorrow) ? t('tomorrow') : t('on {date}', { date: offer.date });
  const values = { restaurant: offer.restaurant, guests: offer.guests, when, time: offer.time };
  const found = offer.seating
    ? t('Found one! {restaurant} has a {seating} table for {guests} {when} at {time}.', { ...values, seating: t(offer.seating).toLocaleLowerCase() })
    : t('Found one! {restaurant} has a table for {guests} {when} at {time}.', values);
  const request = offer.specialRequest ? ` ${t('I’ll pass on your request: “{request}”.', { request: offer.specialRequest })}` : '';
  return `${found}${request} ${t('Shall I book it?')}`;
}

function BubbleButton({ label, outline = false, onPress }: { label: string; outline?: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.bubbleButton, outline && styles.bubbleButtonOutline, pressed && styles.pressed]}>
      <Text style={[styles.bubbleButtonLabel, outline && styles.bubbleButtonOutlineLabel]}>{t(label)}</Text>
    </Pressable>
  );
}

const nativeDriver = Platform.OS !== 'web';

/** Two tan rings breathing behind the stop button while listening. */
function Pulse() {
  const styles = useStyles();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(value, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: nativeDriver }),
      Animated.timing(value, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: nativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [value]);
  const scale = value.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });
  return (
    <>
      <Animated.View style={[styles.ring, styles.ringOuter, { transform: [{ scale }] }]} />
      <Animated.View style={[styles.ring, styles.ringInner]} />
    </>
  );
}

function ThinkingDots() {
  const { t } = useTranslation();
  const styles = useStyles();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(value, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: nativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [value]);
  return (
    <View accessible accessibilityLabel={t('Capy is thinking…')} style={styles.dots}>
      {[0, 1, 2].map(index => (
        <Animated.View key={index} style={[styles.dot, {
          opacity: value.interpolate({ inputRange: [0, index, index + 0.5, index + 1, 3], outputRange: [0.35, 0.35, 1, 0.35, 0.35] }),
        }]} />
      ))}
    </View>
  );
}

// Where the tail starts along the bubble's bottom edge, so its tip lands over Capy's head.
const TAIL_LEFT = 136;

/** Comic-style bubble: dark outline, hard tan shadow and a tail pointing down at Capy. */
function SpeechBubble({ wide, children }: { wide: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.bubbleWrap, wide && styles.bubbleWide]}>
      <View style={styles.bubbleShadow} />
      <View style={styles.tail}>
        <Triangle left={3.5} right={26.1} apex={37.4} top={5} height={29.4} color={colors.tan} />
      </View>
      <View style={styles.bubble}>{children}</View>
      <View style={styles.tail}>
        {/* The outline, then the fill inset by the 2px line; the fill also hides the bubble's border under the tail. */}
        <Triangle left={-1.5} right={21.1} apex={32.4} top={0} height={29.4} color={colors.ink} />
        <Triangle left={1.5} right={18.9} apex={27.6} top={0} height={22.6} color={colors.surface} />
      </View>
    </View>
  );
}

/** A triangle with a flat top edge from `left` to `right` and its tip at (`apex`, `height`). */
function Triangle({ left, right, apex, top, height, color }: {
  left: number; right: number; apex: number; top: number; height: number; color: string;
}) {
  // A border triangle has its tip under the right corner; skewing it moves the tip to `apex`.
  const shear = (apex - right) / height;
  return (
    <View style={{
      position: 'absolute', top, left: left + (height / 2) * shear, width: 0, height: 0,
      borderTopWidth: height, borderTopColor: color, borderLeftWidth: right - left, borderLeftColor: 'transparent',
      transform: [{ skewX: `${(Math.atan(shear) * 180) / Math.PI}deg` }],
    }} />
  );
}

const useStyles = themedStyles(colors => StyleSheet.create({
  spacer: { flexGrow: 1 },
  // The gap between Capy and the controls shrinks first on short screens.
  gap: { flexGrow: 1, maxHeight: 72 },
  stage: { width: '100%', maxWidth: 345, alignSelf: 'center' },
  bubbleWrap: { width: 240, maxWidth: '100%', marginBottom: 36 },
  bubbleWide: { width: 320 },
  bubbleShadow: { position: 'absolute', top: 5, left: 5, right: -5, bottom: -5, borderRadius: 24, backgroundColor: colors.tan },
  bubble: {
    borderRadius: 24, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.surface,
    paddingTop: 22, paddingBottom: 20, paddingHorizontal: 20,
  },
  reply: { gap: 12 },
  message: { color: colors.ink, fontSize: 17, lineHeight: 26, fontWeight: '500' },
  summary: { color: colors.ink, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10 },
  bubbleButton: { flex: 1, minHeight: 46, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  bubbleButtonOutline: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
  bubbleButtonLabel: { color: colors.onDark, fontSize: 15, fontWeight: '700' },
  bubbleButtonOutlineLabel: { color: colors.ink },
  dots: { flexDirection: 'row', gap: 8, alignSelf: 'center', paddingVertical: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.muted },
  tail: { position: 'absolute', top: '100%', marginTop: -2, left: TAIL_LEFT, width: 40, height: 36 },
  companion: { height: 176, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', top: 6, width: 168, height: 168, borderRadius: 84, backgroundColor: colors.peach },
  capy: { width: 176, height: 176 },
  dock: { alignItems: 'center', gap: 4 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  voice: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderRadius: 44, backgroundColor: colors.tan },
  ringOuter: { width: 88, height: 88, opacity: 0.3 },
  ringInner: { width: 78, height: 78, opacity: 0.45 },
  dockButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  talk: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  talkThinking: { backgroundColor: colors.peach },
  pressed: { opacity: 0.65 },
  hint: { alignSelf: 'stretch', textAlign: 'center', color: colors.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderRadius: 28,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingVertical: 6, paddingRight: 6, paddingLeft: 20,
  },
  inputText: { flex: 1, minHeight: 26, paddingVertical: 0, color: colors.ink, fontSize: 17, fontWeight: '500' },
  inputButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
}));
