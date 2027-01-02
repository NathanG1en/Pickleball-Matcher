import * as Sharing from "expo-sharing";
import type { ComponentRef, RefObject } from "react";
import { PixelRatio, Share, type View } from "react-native";
import { captureRef, releaseCapture } from "react-native-view-shot";

/** The same size as the PWA's share image. */
const IMAGE_WIDTH = 1080;
const IMAGE_HEIGHT = 1440;

/**
 * Opens the phone's share sheet with an image of the closing poster. Shares the text summary
 * instead when the image can't be made or sent. Throws if neither works.
 */
export async function shareRecapCard(
  card: RefObject<ComponentRef<typeof View> | null>,
  { title, text }: { readonly title: string; readonly text: string },
): Promise<void> {
  let uri: string | null = null;
  try {
    const scale = PixelRatio.get();
    uri = await captureRef(card as unknown as Parameters<typeof captureRef>[0], {
      format: "png",
      quality: 1,
      result: "tmpfile",
      width: IMAGE_WIDTH / scale,
      height: IMAGE_HEIGHT / scale,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: title });
      return;
    }
  } catch {
    // Fall through to sharing the text.
  } finally {
    if (uri) releaseCapture(uri);
  }
  await Share.share({ message: text, title });
}
