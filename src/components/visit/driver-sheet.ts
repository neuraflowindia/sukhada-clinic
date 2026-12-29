/* driver-sheet.ts — "Show the driver" on a phone: the driver's lines over the whole screen, large enough to be read from the front
   seat (DriverCard.astro, [data-dc-sheet]). The link is an ordinary one to the card on the page (#driver): that is what happens on
   wider screens, and without the script. Esc and the cross close it, and the focus goes back to the link. */
export function mountDriverSheet(): void {
  const sheet = document.querySelector<HTMLDialogElement>('[data-dc-sheet]');
  if (!sheet) return;
  document.querySelectorAll<HTMLAnchorElement>('[data-dc-open]').forEach((link) => link.addEventListener('click', (e) => {
    if (!matchMedia('(max-width: 720px)').matches) return;
    e.preventDefault();
    sheet.showModal();
    sheet.scrollTop = 0;
  }));
  sheet.querySelector('[data-dc-close]')!.addEventListener('click', () => sheet.close());
}
