import { Redirect } from 'expo-router';

/** An address with no page (an old link, a typo) opens the home page. */
export default function NotFound() {
  return <Redirect href="/" />;
}
