import { router, type Href } from 'expo-router';
import { Pressable, type PressableProps } from 'react-native';

/**
 * A pressable that navigates to `href`. Used instead of `<Link asChild><Pressable>` because Link's
 * slot drops Pressable's function-style (`({ pressed }) => ...`), which unstyles the card.
 */
export function PressLink({ href, onPress, ...props }: PressableProps & { href: Href }) {
  return (
    <Pressable
      accessibilityRole="link"
      {...props}
      onPress={(e) => {
        onPress?.(e);
        router.push(href);
      }}
    />
  );
}
