type TimedEvent = {
  registration_closes_at?: Date | string | null;
  end_at: Date | string | null;
  start_at: Date | string;
};

/** New online orders retain the start-time cutoff unless explicitly extended. */
export function registrationDeadline(event: TimedEvent): number {
  return new Date(event.registration_closes_at ?? event.start_at).getTime();
}

/** Existing payments and on-spot entries retain the event's running-time window. */
export function paymentDeadline(event: TimedEvent): number {
  return new Date(event.registration_closes_at ?? event.end_at ??
    new Date(new Date(event.start_at).getTime() + 2 * 60 * 60 * 1000)).getTime();
}
