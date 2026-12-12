import { showToast } from '$lib/ui/toast';
import { beyond20 } from './beyond20';

export function watchBeyond20(client = beyond20) {
  let dismiss: (() => void) | undefined;
  const stop = client.subscribe(({ enabled, checking, available, error }) => {
    dismiss?.();
    if (!enabled) return;
    if (checking && error) {
      dismiss = showToast('Beyond20 is still starting. This message was not sent.');
    } else if (!checking && !available) {
      dismiss = showToast('Beyond20 not detected. Try opening this sheet in a new tab.');
    } else if (error) {
      dismiss = showToast(error);
    }
  });
  return () => {
    stop();
    dismiss?.();
  };
}
