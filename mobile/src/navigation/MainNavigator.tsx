import {
  themedStyles,
  useTheme,
  usePreferences,
  useTranslation,
} from '../providers/AppPreferences';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthIcon, type IconName } from '../components/auth/AuthIcon';
import { AccountSidebar } from '../components/main/AccountSidebar';
import {
  HeaderProfileContext,
  type HeaderAction,
} from '../components/main/AppScreen';
import {
  ConfirmBookingScreen,
  DiningScreen,
  ReserveTableScreen,
  RestaurantDetailScreen,
  RestaurantReviewsScreen,
  TableReservedScreen,
} from '../screens/dining/DiningScreens';
import { BookingDetailsScreen, BookingsScreen } from '../screens/dining/BookingsScreens';
import { AssistantScreen, greeting } from '../screens/assistant/AssistantScreen';
import { EventDetailsScreen } from '../screens/schedule/EventDetailsScreen';
import { EventFormScreen } from '../screens/schedule/EventFormScreen';
import { ScheduleScreen } from '../screens/schedule/ScheduleScreen';
import { EditProfileScreen } from '../screens/settings/EditProfileScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { errorMessage } from '../services/api';
import { cancelBooking, loadBookings, type MyBooking } from '../services/bookings';
import { authService, avatarImage } from '../services/authService';
import { clearReminders, syncReminders } from '../services/reminders';
import {
  SoldOutError,
  bookTable,
  loadSlots,
  validBookingContact,
  type BookingDraft,
  type Restaurant,
  type Slot,
} from '../services/dining';
import {
  bookingOnDelete,
  createEvent,
  deleteEvent,
  loadSchedule,
  updateEvent,
} from '../services/events';
import { dateKey } from '../services/scheduleDates';
import type { AuthProfile } from '../types/auth';
import type { EventDraft, ScheduleEvent } from '../types/schedule';

type Tab = 'schedule' | 'restaurant' | 'assistant';
type DiningRoute =
  | { name: 'dining' }
  | { name: 'bookings' }
  | { name: 'booking'; bookingId: string }
  | { name: 'detail'; restaurant: Restaurant }
  | { name: 'reviews'; restaurant: Restaurant }
  | {
      name: 'reserve' | 'confirm';
      restaurant: Restaurant;
      draft: BookingDraft;
      from: 'dining' | 'detail';
    }
  | {
      name: 'reserved';
      restaurant: Restaurant;
      draft: BookingDraft;
      from: 'dining' | 'detail';
      confirmationId: string;
    };
type ScheduleView = 'agenda' | 'calendar';
type ScheduleRoute =
  | { name: ScheduleView }
  | { name: 'add'; from: ScheduleView }
  | { name: 'details' | 'edit'; eventId: string; from: ScheduleView };

const tabs: { tab: Tab; label: string; menuLabel: string; icon: IconName }[] = [
  {
    tab: 'schedule',
    label: 'Schedule',
    menuLabel: 'Schedule',
    icon: 'calendarClock',
  },
  {
    tab: 'restaurant',
    label: 'Dining',
    menuLabel: 'Restaurants',
    icon: 'utensils',
  },
  {
    tab: 'assistant',
    label: 'AI Assistant',
    menuLabel: 'Chat with Rono',
    icon: 'chat',
  },
];

function MainTabs({
  selected,
  onSelect,
}: {
  selected?: Tab;
  onSelect: (tab: Tab) => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['bottom']} style={styles.tabSurface}>
      <View accessibilityRole="tablist" style={styles.tabRow}>
        {tabs.map(({ tab, label, icon }) => {
          const active = tab === selected;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(tab)}
              style={styles.tab}
            >
              <AuthIcon
                name={icon}
                size={23}
                tint={active ? colors.ink : colors.muted}
              />
              <Text style={[styles.tabLabel, active && styles.activeLabel]}>
                {t(label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export function MainNavigator({
  profile: initialProfile,
  onSignOut,
}: {
  profile: AuthProfile | null;
  onSignOut: () => void;
}) {
  const styles = useStyles();
  const { t, language } = useTranslation();
  const { preferences: { reminders } } = usePreferences();
  const [profile, setProfile] = useState(initialProfile);
  const [destination, setDestination] = useState<Tab>('schedule');
  const [settings, setSettings] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [route, setRoute] = useState<ScheduleRoute>({ name: 'agenda' });
  const [selected, setSelected] = useState(() => dateKey(new Date()));
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [dining, setDining] = useState<DiningRoute>({ name: 'dining' });
  const [chatHistory, setChatHistory] = useState(false);
  const [assistantKeyboardVisible, setAssistantKeyboardVisible] = useState(false);
  const assistantActive = destination === 'assistant' && !settings && !editingProfile && !chatHistory;

  useEffect(() => {
    if (!assistantActive || Platform.OS === 'web') return;
    setAssistantKeyboardVisible(Keyboard.isVisible());
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setAssistantKeyboardVisible(true);
    });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      setAssistantKeyboardVisible(false);
    });
    return () => {
      show.remove();
      hide.remove();
      setAssistantKeyboardVisible(false);
    };
  }, [assistantActive]);
  const [bookingError, setBookingError] = useState('');
  // The user's table bookings, loaded each time My bookings opens. `items` stays while a reload runs.
  const [bookings, setBookings] = useState<{ items: MyBooking[] | null; error: string }>({ items: null, error: '' });
  const [bookingsAttempt, setBookingsAttempt] = useState(0);
  const [cancelError, setCancelError] = useState('');
  // Bookable times for the restaurant, date and party size being reserved.
  const [slots, setSlots] = useState<{ key: string; items: Slot[] | null; error: string }>({ key: '', items: null, error: '' });
  const [slotsAttempt, setSlotsAttempt] = useState(0);
  const writeInProgress = useRef(false);

  useEffect(() => {
    let active = true;
    loadSchedule().then(
      saved => {
        if (active) setEvents(saved);
      },
      () => {
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  // Keep the phone's reminders in step with the schedule: every create, edit, delete or booking changes `events`.
  useEffect(() => {
    if (!events) return;
    if (reminders) void syncReminders(events, t);
    else void clearReminders();
    // `t` changes on every render; the language is what changes the wording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, reminders, language]);

  const bookingsOpen = destination === 'restaurant' && dining.name === 'bookings';
  useEffect(() => {
    if (!bookingsOpen) return;
    let active = true;
    loadBookings().then(
      items => {
        if (active) setBookings({ items, error: '' });
      },
      reason => {
        if (active) setBookings(current => ({ ...current, error: current.items ? '' : errorMessage(reason, 'Couldn’t load your bookings.') }));
      },
    );
    return () => {
      active = false;
    };
  }, [bookingsOpen, bookingsAttempt]);

  const back = useCallback(() => {
    if (menuOpen) {
      setMenuOpen(false);
      return true;
    }
    if (writeInProgress.current) return true;
    if (editingProfile || settings) {
      Keyboard.dismiss();
      if (editingProfile) setEditingProfile(false);
      else setSettings(false);
      return true;
    }
    if (destination === 'restaurant' && dining.name !== 'dining') {
      Keyboard.dismiss();
      setBookingError('');
      if (dining.name === 'confirm') setDining({ ...dining, name: 'reserve' });
      else if (dining.name === 'booking') {
        setCancelError('');
        setDining({ name: 'bookings' });
      }
      else if (dining.name === 'reviews' || (dining.name === 'reserve' && dining.from === 'detail')) {
        setDining({ name: 'detail', restaurant: dining.restaurant });
      } else setDining({ name: 'dining' });
      return true;
    }
    if (destination === 'assistant' && chatHistory) {
      setChatHistory(false);
      return true;
    }
    if (route.name === 'calendar') {
      setRoute({ name: 'agenda' });
      return true;
    }
    if ('from' in route) {
      Keyboard.dismiss();
      setSaveError('');
      setRoute(
        route.name === 'edit'
          ? { ...route, name: 'details' }
          : { name: route.from },
      );
      return true;
    }
    if (destination === 'schedule') return false;
    setDestination('schedule');
    return true;
  }, [route, destination, menuOpen, settings, editingProfile, dining, chatHistory]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      back,
    );
    return () => subscription.remove();
  }, [back]);

  const event =
    route.name === 'details' || route.name === 'edit'
      ? events?.find(item => item.id === route.eventId)
      : undefined;

  const slotsKey =
    dining.name === 'reserve' || dining.name === 'confirm'
      ? `${dining.restaurant.id}|${dining.draft.date}|${dining.draft.guests}`
      : '';
  const currentSlots = slots.key === slotsKey ? slots : { key: slotsKey, items: null, error: '' };

  useEffect(() => {
    if (!slotsKey) return;
    const [restaurantId, date, guests] = slotsKey.split('|');
    let active = true;
    loadSlots(restaurantId, date, Number(guests)).then(
      items => {
        if (!active) return;
        setSlots({ key: slotsKey, items, error: '' });
        // A time picked earlier may be gone for this date or party size.
        setDining(current =>
          (current.name === 'reserve' || current.name === 'confirm') &&
          current.draft.time &&
          !items.some(slot => slot.time === current.draft.time)
            ? { ...current, name: 'reserve', draft: { ...current.draft, time: '' } }
            : current,
        );
      },
      reason => {
        if (active) setSlots({ key: slotsKey, items: null, error: errorMessage(reason) });
      },
    );
    return () => {
      active = false;
    };
  }, [slotsKey, slotsAttempt]);

  function reloadSlots() {
    setSlots({ key: '', items: null, error: '' });
    setSlotsAttempt(attempt => attempt + 1);
  }

  async function refreshSchedule() {
    setEvents(await loadSchedule());
    setLoadFailed(false);
  }

  // Runs one change against the API, then shows the result.
  async function commit(
    action: () => Promise<{ events: ScheduleEvent[]; date: string; route: ScheduleRoute }>,
    fallback: string,
  ) {
    if (writeInProgress.current) return;
    writeInProgress.current = true;
    setSaving(true);
    setSaveError('');
    Keyboard.dismiss();
    try {
      const result = await action();
      setEvents(result.events);
      setSelected(result.date);
      setRoute(result.route);
    } catch (reason) {
      setSaveError(errorMessage(reason, fallback));
    } finally {
      writeInProgress.current = false;
      setSaving(false);
    }
  }

  function saveDraft(draft: EventDraft) {
    if (!events || (route.name !== 'add' && route.name !== 'edit')) return;
    const { from } = route;
    commit(async () => {
      if (!event) {
        const created = await createEvent(draft);
        return { events: [...events, created], date: created.date, route: { name: from } };
      }
      const updated = await updateEvent(event, draft);
      return {
        events: events.map(item => (item.id === event.id ? updated : item)),
        date: updated.date,
        route: { name: 'details', eventId: event.id, from },
      };
    }, 'Couldn’t save this event. Try again.');
  }

  function removeEvent() {
    if (!events || !event || route.name !== 'details') return;
    // Deleting a booked event cancels the booking, which is not allowed within 1 hour of the reservation.
    if (bookingOnDelete(event) === 'closed') {
      setSaveError('This booking can’t be cancelled within 1 hour of the reservation time.');
      return;
    }
    const { from } = route;
    commit(async () => {
      await deleteEvent(event);
      return { events: events.filter(item => item.id !== event.id), date: event.date, route: { name: from } };
    }, 'Couldn’t delete this event. Try again.');
  }

  async function cancelMyBooking(id: string) {
    if (writeInProgress.current) return;
    writeInProgress.current = true;
    setSaving(true);
    setCancelError('');
    try {
      await cancelBooking(id);
      setBookings(current => ({
        ...current,
        items: current.items?.map(item => (item.id === id ? { ...item, cancelled: true, canCancel: false } : item)) ?? null,
      }));
      // The server removed the booking's schedule event.
      refreshSchedule().catch(() => undefined);
    } catch (reason) {
      setCancelError(errorMessage(reason, 'Couldn’t cancel this booking. Try again.'));
    } finally {
      writeInProgress.current = false;
      setSaving(false);
    }
  }

  function openBookings() {
    setCancelError('');
    setBookings(current => ({ ...current, error: '' }));
    setDining({ name: 'bookings' });
    navigate('restaurant');
  }

  function navigate(next: Tab) {
    setDestination(next);
    // The Chat tab always opens on Rono, not on the history.
    if (next === 'assistant') setChatHistory(false);
    setSettings(false);
    setMenuOpen(false);
  }

  async function saveProfile(name: string, email: string, photo?: string, currentPassword?: string) {
    writeInProgress.current = true;
    try {
      const updated = await authService.updateProfile(name, email, photo, currentPassword);
      Keyboard.dismiss();
      setProfile(updated);
      setDining(current =>
        'draft' in current &&
        current.name !== 'reserved' &&
        current.draft.name === (profile?.name ?? '')
          ? { ...current, draft: { ...current.draft, name: updated.name } }
          : current,
      );
      setEditingProfile(false);
    } finally {
      writeInProgress.current = false;
    }
  }

  const menuAction: HeaderAction = {
    label: 'Open account menu',
    icon: 'menu',
    accent: true,
    onPress: () => setMenuOpen(true),
  };

  const backAction: HeaderAction = {
    label: 'Go back',
    icon: 'back',
    onPress: back,
  };

  function openProfile() {
    if (writeInProgress.current || editingProfile) return;
    Keyboard.dismiss();
    setMenuOpen(false);
    setEditingProfile(true);
  }

  function startBooking(
    restaurant: Restaurant,
    from: 'dining' | 'detail',
    // Open on the first day that still has a table, not on a day with nothing to pick.
    date = restaurant.slots[0]?.date ?? dateKey(new Date()),
    time = '',
  ) {
    setBookingError('');
    setDining({
      name: 'reserve',
      restaurant,
      from,
      draft: {
        date,
        guests: 2,
        time,
        seating: restaurant.seating[0] ?? '',
        name: profile?.name ?? '',
        phone: '',
        request: '',
        addToSchedule: true,
      },
    });
  }

  function changeBooking(changes: Partial<BookingDraft>) {
    if (writeInProgress.current) return;
    setBookingError('');
    setDining(current => {
      if (current.name !== 'reserve' && current.name !== 'confirm')
        return current;
      const draft = { ...current.draft, ...changes };
      // Times depend on the date and party size, so the time has to be picked again.
      if (draft.date !== current.draft.date || draft.guests !== current.draft.guests)
        draft.time = '';
      return { ...current, draft };
    });
  }

  async function confirmBooking() {
    if (
      writeInProgress.current ||
      dining.name !== 'confirm' ||
      !validBookingContact(dining.draft)
    )
      return;
    const { restaurant, draft } = dining;
    const slot = currentSlots.items?.find(item => item.time === draft.time);
    if (!slot) {
      setBookingError(
        'That time is unavailable. Go back and choose another time.',
      );
      return;
    }

    writeInProgress.current = true;
    setSaving(true);
    setBookingError('');
    Keyboard.dismiss();
    try {
      const confirmationId = await bookTable(restaurant.id, slot, draft);
      // The server adds the calendar event; a failed refresh must not hide the booking.
      if (draft.addToSchedule) await refreshSchedule().catch(() => undefined);
      setDining({ ...dining, name: 'reserved', confirmationId });
    } catch (reason) {
      setBookingError(errorMessage(reason, 'Couldn’t book this table. Try again.'));
      if (reason instanceof SoldOutError) reloadSlots();
    } finally {
      writeInProgress.current = false;
      setSaving(false);
    }
  }

  function diningScreen() {
    if (dining.name === 'dining') {
      return (
        <DiningScreen
          menuAction={menuAction}
          onBookings={openBookings}
          onOpen={restaurant => setDining({ name: 'detail', restaurant })}
          onReserve={(restaurant, date, time) =>
            startBooking(restaurant, 'dining', date, time)
          }
        />
      );
    }
    if (dining.name === 'bookings') {
      return (
        <BookingsScreen
          bookings={bookings.items}
          error={bookings.error}
          onRetry={() => {
            setBookings(current => ({ ...current, error: '' }));
            setBookingsAttempt(attempt => attempt + 1);
          }}
          onOpen={booking => {
            setCancelError('');
            setDining({ name: 'booking', bookingId: booking.id });
          }}
          onFindTable={() => setDining({ name: 'dining' })}
          back={backAction}
        />
      );
    }
    if (dining.name === 'booking') {
      const booking = bookings.items?.find(item => item.id === dining.bookingId);
      if (!booking) return null;
      return (
        <BookingDetailsScreen
          booking={booking}
          cancelling={saving}
          error={cancelError}
          onCancel={() => cancelMyBooking(booking.id)}
          back={backAction}
        />
      );
    }
    const { restaurant } = dining;
    if (dining.name === 'detail') {
      return (
        <RestaurantDetailScreen
          restaurant={restaurant}
          back={backAction}
          onReserve={() => startBooking(restaurant, 'detail')}
          onReviews={() => setDining({ name: 'reviews', restaurant })}
        />
      );
    }
    if (dining.name === 'reviews') {
      return <RestaurantReviewsScreen restaurant={restaurant} back={backAction} />;
    }
    const { draft } = dining;
    if (dining.name === 'reserve') {
      return (
        <ReserveTableScreen
          restaurant={restaurant}
          draft={draft}
          times={currentSlots.items?.map(slot => slot.time) ?? null}
          timesError={currentSlots.error}
          onRetryTimes={reloadSlots}
          back={backAction}
          onChange={changeBooking}
          onContinue={() => setDining({ ...dining, name: 'confirm' })}
        />
      );
    }
    if (dining.name === 'confirm') {
      return (
        <ConfirmBookingScreen
          restaurant={restaurant}
          draft={draft}
          back={backAction}
          onChange={changeBooking}
          saving={saving}
          error={bookingError}
          onConfirm={confirmBooking}
        />
      );
    }
    if (dining.name !== 'reserved') return null;
    return (
      <TableReservedScreen
        restaurant={restaurant}
        draft={draft}
        confirmationId={dining.confirmationId}
        back={backAction}
        onDining={() => setDining({ name: 'dining' })}
        onSchedule={() => {
          setSelected(draft.date);
          setRoute({ name: 'agenda' });
          setDining({ name: 'dining' });
          navigate('schedule');
        }}
      />
    );
  }

  function screen() {
    if (settings) {
      return (
        <SettingsScreen
          profile={profile}
          menuAction={menuAction}
          onBack={back}
          onEditProfile={openProfile}
        />
      );
    }
    if (destination === 'restaurant') return diningScreen();
    if (destination === 'assistant') {
      return (
        <AssistantScreen
          account={profile?.email ?? ''}
          keyboardVisible={assistantActive && assistantKeyboardVisible}
          menuAction={menuAction}
          greetingText={greeting(t, profile?.name ?? '', events)}
          // Chronos AI may have added, booked or cancelled something.
          onScheduleChanged={() => refreshSchedule().catch(() => undefined)}
          onViewSchedule={() => {
            setRoute({ name: 'agenda' });
            navigate('schedule');
          }}
          history={{ open: chatHistory, onOpen: () => setChatHistory(true), back: backAction }}
        />
      );
    }
    if (route.name === 'add' || route.name === 'edit') {
      return (
        <EventFormScreen
          date={selected}
          event={event}
          saving={saving}
          saveError={saveError}
          onBack={back}
          onSave={saveDraft}
        />
      );
    }
    if (route.name === 'details' && event) {
      return (
        <EventDetailsScreen
          event={event}
          deleting={saving}
          deleteError={saveError}
          onBack={back}
          onDelete={removeEvent}
          onEdit={() => {
            setSaveError('');
            setRoute({ ...route, name: 'edit' });
          }}
        />
      );
    }
    const view = route.name === 'calendar' ? 'calendar' : 'agenda';
    return (
      <ScheduleScreen
        key={view}
        monthly={view === 'calendar'}
        selected={selected}
        events={events}
        loadFailed={loadFailed}
        onSelect={setSelected}
        leftAction={
          view === 'calendar'
            ? { label: 'Go back', icon: 'back', onPress: back }
            : menuAction
        }
        onFullCalendar={() => setRoute({ name: 'calendar' })}
        onFindTable={() => navigate('restaurant')}
        onRetry={() => {
          setLoadFailed(false);
          setLoadAttempt(attempt => attempt + 1);
        }}
        onAdd={() => setRoute({ name: 'add', from: view })}
        onOpen={item =>
          setRoute({ name: 'details', eventId: item.id, from: view })
        }
      />
    );
  }

  const showTabs =
    !editingProfile &&
    (settings ||
      (destination === 'schedule' && route.name === 'agenda') ||
      (destination === 'restaurant' && dining.name === 'dining') ||
      destination === 'assistant');
  return (
    <SafeAreaView
      edges={showTabs ? ['top', 'left', 'right'] : undefined}
      style={styles.safe}
    >
      <HeaderProfileContext.Provider
        value={{
          name: profile?.name ?? '',
          image: avatarImage(profile),
          onPress: editingProfile || saving ? undefined : openProfile,
        }}
      >
        <View style={editingProfile ? styles.hidden : styles.scene}>
          {screen()}
        </View>
        {editingProfile && (
          <EditProfileScreen
            profile={profile}
            onBack={back}
            onSave={saveProfile}
          />
        )}
      </HeaderProfileContext.Provider>
      {showTabs && !(assistantActive && assistantKeyboardVisible) && (
        <MainTabs
          selected={settings ? undefined : destination}
          onSelect={navigate}
        />
      )}
      {menuOpen && (
        <AccountSidebar
          profile={profile}
          items={[
            ...tabs.map(({ tab, menuLabel, icon }) => ({
              label: menuLabel,
              icon,
              selected: !settings && destination === tab && !(tab === 'restaurant' && (dining.name === 'bookings' || dining.name === 'booking')),
              onPress: () => navigate(tab),
            })),
            {
              label: 'My bookings',
              icon: 'calendar' as const,
              selected: !settings && destination === 'restaurant' && (dining.name === 'bookings' || dining.name === 'booking'),
              onPress: openBookings,
            },
          ]}
          settings={{
            label: 'Settings',
            icon: 'settings',
            selected: settings,
            onPress: () => {
              setMenuOpen(false);
              setSettings(true);
            },
          }}
          onClose={() => setMenuOpen(false)}
          onSignOut={onSignOut}
          onEditProfile={openProfile}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = themedStyles(colors =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.cream },
    scene: { flex: 1 },
    hidden: { display: 'none' },
    tabSurface: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.border,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },
    tabRow: {
      flexDirection: 'row',
      alignSelf: 'center',
      width: '100%',
      maxWidth: 560,
      paddingHorizontal: 12,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 62,
      gap: 4,
      paddingHorizontal: 3,
      paddingVertical: 8,
    },
    tabLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '500',
      textAlign: 'center',
    },
    activeLabel: { color: colors.ink, fontWeight: '700' },
  }),
);
