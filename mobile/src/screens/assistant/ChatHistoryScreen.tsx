import { themedStyles, useTranslation } from '../../providers/AppPreferences';
import { Fragment } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { AppScreen, type HeaderAction } from '../../components/main/AppScreen';
import { ClayBubble } from '../../components/main/ClayBubble';
import { HISTORY_LIMIT, type ChatMessage } from '../../services/assistant';
import { dateKey, formatDate, offsetDays } from '../../services/scheduleDates';

/** The saved conversation with Chronos AI, read-only, newest at the bottom. */
export function ChatHistoryScreen({ messages, back }: { messages: ChatMessage[]; back: HeaderAction }) {
  const { t, locale } = useTranslation();
  const styles = useStyles();
  const today = dateKey(new Date());

  function dayLabel(key: string) {
    if (key === today) return t('Today');
    if (key === offsetDays(today, -1)) return t('Yesterday');
    return formatDate(key, { weekday: 'short', day: 'numeric', month: 'short' }, locale);
  }

  return (
    <AppScreen title={t('Chat history')} left={back} showProfile fill startAtEnd>
      <Text style={styles.note}>{t('Only your last {count} messages are kept.', { count: HISTORY_LIMIT })}</Text>
      {messages.length === 0 ? (
        <View style={styles.empty}>
          <Image source={require('../../../assets/images/chronos/avatar.png')} accessible={false} style={styles.emptyAvatar} />
          <Text style={styles.emptyText}>{t('No messages yet. Talk to Chronos AI and your chat shows up here.')}</Text>
        </View>
      ) : (
        <View style={styles.messages}>
          {messages.map((message, index) => {
            const day = dateKey(new Date(message.sentAt));
            const newDay = index === 0 || day !== dateKey(new Date(messages[index - 1].sentAt));
            return (
              <Fragment key={message.id}>
                {newDay && <Text accessibilityRole="header" style={styles.day}>{dayLabel(day).toLocaleUpperCase(locale)}</Text>}
                <MessageRow message={message} />
              </Fragment>
            );
          })}
        </View>
      )}
    </AppScreen>
  );
}

function MessageRow({ message }: { message: ChatMessage }) {
  const { t } = useTranslation();
  const styles = useStyles();
  if (message.role === 'user') {
    return (
      <View style={[styles.row, styles.rowUser]}>
        <ClayBubble kind="user" accessible accessibilityLabel={`${t('You')}: ${message.text}`} style={styles.bubble}>
          <Text style={[styles.text, styles.textUser]}>{message.text}</Text>
        </ClayBubble>
      </View>
    );
  }
  return (
    <View style={styles.row}>
      <View style={styles.avatar}>
        <Image source={require('../../../assets/images/chronos/avatar.png')} accessible={false} style={styles.avatarImage} />
      </View>
      <ClayBubble kind="reply" accessible accessibilityLabel={`${t('Chronos AI')}: ${message.text}`} style={styles.bubble}>
        <Text style={styles.text}>{message.text}</Text>
      </ClayBubble>
    </View>
  );
}

const useStyles = themedStyles(colors => StyleSheet.create({
  note: { color: colors.muted, fontSize: 15, lineHeight: 22, fontWeight: '500', textAlign: 'center' },
  // Short conversations sit at the bottom, next to the tab bar, like a chat.
  messages: { flexGrow: 1, justifyContent: 'flex-end', gap: 18 },
  day: { color: colors.muted, fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 1, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  rowUser: { justifyContent: 'flex-end' },
  avatar: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.peach },
  avatarImage: { width: 40, height: 40 },
  // Never narrower than the tail picture, even for a one-word message.
  bubble: { minWidth: 84, maxWidth: 286, flexShrink: 1, alignItems: 'center', paddingVertical: 16, paddingHorizontal: 22 },
  text: { color: colors.ink, fontSize: 17, lineHeight: 26, fontWeight: '500' },
  textUser: { color: colors.onDark },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 16 },
  emptyAvatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.peach },
  emptyText: { color: colors.muted, fontSize: 16, lineHeight: 24, fontWeight: '500', textAlign: 'center' },
}));
