import { SELL_BEFORE_MONEY_RUNS_OUT } from '@/lib/addaEvents';
import { ADDA_REVIEW_ROUTES } from '@/lib/addaReview';
import { SceneHeaderStatic } from '@/components/scene/SceneHeader';
import { MockHostedAuth } from '@/components/scene/hosted/hostedAuth';
import { AddaEventView } from '@/components/scene/hosted/adda/AddaEventView';

/** Static review data never creates an event, attendee or payment order. */
export default function AddaDesignReview() {
  return <div className="adda-review-surface min-h-full">
    <SceneHeaderStatic />
    <div className="venue-surface hosted-root">
      <MockHostedAuth>
        <AddaEventView event={SELL_BEFORE_MONEY_RUNS_OUT} page={SELL_BEFORE_MONEY_RUNS_OUT.page} api="mock" previewRoutes={ADDA_REVIEW_ROUTES} />
      </MockHostedAuth>
    </div>
  </div>;
}
