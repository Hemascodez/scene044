import { redirect } from 'next/navigation';
import { ADDA_PUBLISHED_EVENT_PATH } from '@/lib/addaReview';

export default function AddaTicketDesignReview() {
  // Drop mock ticket/query parameters: these can never identify a paid ticket.
  redirect(ADDA_PUBLISHED_EVENT_PATH);
}
