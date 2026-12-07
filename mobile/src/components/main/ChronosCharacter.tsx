import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

// The poses are rendered by design/chronos-character-3d.swift.
const faces = {
  happy: require('../../../assets/images/chronos/happy.png'),
  closed: require('../../../assets/images/chronos/closed.png'),
  half: require('../../../assets/images/chronos/half.png'),
  open: require('../../../assets/images/chronos/open.png'),
  blink: require('../../../assets/images/chronos/blink.png'),
};

export type Face = keyof typeof faces;

// Mouth shapes while speaking, one per step.
const TALK: Face[] = ['half', 'open', 'closed', 'open', 'half', 'happy'];
const STEP_MS = 130;

/**
 * Chronos, the clock companion. It rests on `face`, moves its mouth for a moment whenever `speech` changes to
 * something new (longer for longer sentences), and blinks now and then while happy.
 */
export function ChronosCharacter({ face, speech, size }: { face: Face; speech: string; size: number }) {
  const [mouth, setMouth] = useState<Face | null>(null);
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (!speech) return;
    const steps = Math.min(30, Math.max(8, Math.round(speech.length / 3)));
    let step = 0;
    const timer = setInterval(() => {
      if (step === steps) {
        clearInterval(timer);
        setMouth(null);
        return;
      }
      setMouth(TALK[step % TALK.length]);
      step += 1;
    }, STEP_MS);
    return () => {
      clearInterval(timer);
      setMouth(null);
    };
  }, [speech]);

  useEffect(() => {
    if (face !== 'happy') return;
    let reopen: ReturnType<typeof setTimeout> | undefined;
    const timer = setInterval(() => {
      setBlinking(true);
      reopen = setTimeout(() => setBlinking(false), 150);
    }, 3600);
    return () => {
      clearInterval(timer);
      clearTimeout(reopen);
      setBlinking(false);
    };
  }, [face]);

  const shown = mouth ?? (blinking ? 'blink' : face);
  return (
    <View style={{ width: size, height: size }}>
      {/* All poses stay loaded and only one is visible, so changing pose never flickers. */}
      {(Object.keys(faces) as Face[]).map(name => (
        <Image key={name} source={faces[name]} accessible={false}
          style={[styles.pose, { width: size, height: size, opacity: name === shown ? 1 : 0 }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pose: { position: 'absolute', top: 0, left: 0 },
});
