import { useTheme } from '../../providers/AppPreferences';
import { Image, type ImageSourcePropType } from 'react-native';

const icons = {
  back: require('../../../assets/icons/back.png'),
  calendar: require('../../../assets/icons/calendar.png'),
  calendarClock: require('../../../assets/icons/calendarClock.png'),
  chat: require('../../../assets/icons/chat.png'),
  check: require('../../../assets/icons/check.png'),
  chevronLeft: require('../../../assets/icons/chevronLeft.png'),
  chevronRight: require('../../../assets/icons/chevronRight.png'),
  eye: require('../../../assets/icons/eye.png'),
  lock: require('../../../assets/icons/lock.png'),
  logOut: require('../../../assets/icons/logOut.png'),
  mail: require('../../../assets/icons/mail.png'),
  mailCheck: require('../../../assets/icons/mailCheck.png'),
  menu: require('../../../assets/icons/menu.png'),
  plane: require('../../../assets/icons/plane.png'),
  plus: require('../../../assets/icons/plus.png'),
  restaurant: require('../../../assets/icons/restaurant.png'),
  settings: require('../../../assets/icons/settings.png'),
  sparkles: require('../../../assets/icons/sparkles.png'),
  user: require('../../../assets/icons/user.png'),
  utensils: require('../../../assets/icons/utensils.png'),
};

export type IconName = keyof typeof icons;

export function AuthIcon({ name, size = 22, tint }: {
  name: IconName;
  size?: number;
  tint?: string;
}) {
  const { colors } = useTheme();
  return <Image source={icons[name]} accessible={false} style={{ width: size, height: size, tintColor: tint ?? colors.ink }} />;
}

export function BrandIcon({ size, source = require('../../../assets/images/chronos-icon.png') }: {
  size: number;
  source?: ImageSourcePropType;
}) {
  return <Image source={source} accessible={false}
    resizeMode="contain" style={{ width: size, height: size }} />;
}
