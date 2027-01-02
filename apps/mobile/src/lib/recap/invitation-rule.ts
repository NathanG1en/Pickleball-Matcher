/** The invitation shows once per account and year, until it is closed or the recap is opened. */
export function shouldShowRecapInvitation(
  recap: { readonly seen: boolean } | null | undefined,
  seenOnDevice: boolean | null,
): boolean {
  // `seenOnDevice` is null until storage has been read. Wait for it, so the card can't flash.
  return Boolean(recap) && !recap!.seen && seenOnDevice === false;
}
