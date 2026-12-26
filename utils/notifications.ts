export const notificationsSupported = () => typeof Notification !== 'undefined';

/** Shows a notification if allowed. Android only accepts them through the service worker. */
export const notify = async (title: string, options: NotificationOptions & { path?: string } = {}): Promise<boolean> => {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false;
  const { path = '/', ...rest } = options;
  const base = '/Ministry-Manager/';
  const settings: NotificationOptions = {
    icon: `${base}apple-touch-icon.png`, data: { url: `${base}#${path}` }, ...rest,
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration?.active) await registration.showNotification(title, settings);
    else new Notification(title, settings);
    return true;
  } catch (error) {
    console.warn('Could not show a notification:', error);
    return false;
  }
};
