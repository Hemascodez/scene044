import { redirect } from 'next/navigation';
import { ADDA_PUBLISHED_EVENT_PATH } from '@/lib/addaReview';

/** The owner approved publication. Previously shared review links now open real registration. */
export default function AddaDesignReview() {
  redirect(ADDA_PUBLISHED_EVENT_PATH);
}
