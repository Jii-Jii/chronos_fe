import type { ReactNode } from 'react';
import { Image, Platform, StyleSheet, View, type ViewProps } from 'react-native';
import { themedStyles, usePreferences } from '../../providers/AppPreferences';

// Light and dark picture of each tail (drawn by design/bubble-tails.swift).
const tails = {
  speech: [require('../../../assets/images/bubble/tail-down.png'), require('../../../assets/images/bubble/tail-down-dark.png')],
  reply: [require('../../../assets/images/bubble/tail-left.png'), require('../../../assets/images/bubble/tail-left-dark.png')],
  user: [require('../../../assets/images/bubble/tail-right-user.png'), require('../../../assets/images/bubble/tail-right-user-dark.png')],
};

/**
 * A soft 3D chat bubble. `speech` is Chronos talking, tail pointing down; `reply` and `user` are the two sides
 * of the chat history, tail at the bottom left or right. Size and padding come from `style`.
 */
export function ClayBubble({ kind, tailLeft = 0, style, children, ...view }: ViewProps & {
  kind: keyof typeof tails;
  /** For `speech`: where the tail starts along the bottom edge. */
  tailLeft?: number;
  children: ReactNode;
}) {
  const styles = useStyles();
  const dark = usePreferences().preferences.appearance === 'dark';
  return (
    <View {...view} style={style}>
      <View style={[styles.body, kind === 'user' ? styles.userBody : styles.chronosBody]} />
      <Image source={tails[kind][dark ? 1 : 0]} accessible={false}
        style={[styles.tail, kind === 'speech' ? [styles.tailDown, { left: tailLeft - 20 }] : kind === 'reply' ? styles.tailLeft : styles.tailRight]} />
      {/* Its own view so that in a browser the text is painted over the body and tail. */}
      <View>{children}</View>
    </View>
  );
}

// Browsers and phones name the gradient style differently.
function gradient(top: string, bottom: string) {
  const image = `linear-gradient(180deg, ${top} 0%, ${bottom} 72%)`;
  return Platform.OS === 'web' ? ({ backgroundImage: image } as object) : { experimental_backgroundImage: image };
}

const useStyles = themedStyles(colors => StyleSheet.create({
  body: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 30 },
  chronosBody: {
    backgroundColor: colors.bubbleBottom, ...gradient(colors.bubbleTop, colors.bubbleBottom),
    boxShadow: `inset -4px -8px 14px ${colors.bubbleShade}, inset 3px 5px 8px ${colors.bubbleGlow}, 0px 12px 22px ${colors.bubbleDrop}`,
  },
  userBody: {
    backgroundColor: colors.userBubbleBottom, ...gradient(colors.userBubbleTop, colors.userBubbleBottom),
    boxShadow: `inset -4px -8px 12px ${colors.userBubbleShade}, inset 3px 5px 8px ${colors.userBubbleGlow}, 0px 12px 22px ${colors.userBubbleDrop}`,
  },
  tail: { position: 'absolute', width: 80, height: 70 },
  tailDown: { bottom: -46 },
  tailLeft: { left: -24, bottom: -34 },
  tailRight: { right: -24, bottom: -34 },
}));
