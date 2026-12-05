import * as WebBrowser from 'expo-web-browser';
import { palette } from './theme';

export function openUrl(url?: string) {
  if (!url) return;
  WebBrowser.openBrowserAsync(url, {
    toolbarColor: palette.bg,
    controlsColor: palette.accent,
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  });
}
