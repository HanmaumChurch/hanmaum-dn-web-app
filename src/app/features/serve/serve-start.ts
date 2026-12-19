import { Observable } from 'rxjs';

/** Recheck on tab return and split waits longer than the browser timeout limit. */
export function atStart(startsAt: string): Observable<void> {
  const start = Date.parse(startsAt);
  return new Observable(subscriber => {
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      const remaining = start - Date.now();
      if (remaining > 0) {
        timer = window.setTimeout(check, Math.min(remaining, 2_147_483_647));
      } else {
        subscriber.next();
        subscriber.complete();
      }
    };
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  });
}
