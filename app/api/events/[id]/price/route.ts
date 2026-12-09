import { eventApi, eventBody } from '@/lib/eventApi';
import { eventIdValue } from '@/lib/hostedEventData';
import { quoteEventPrice } from '@/lib/eventPricing';
export async function POST(request: Request, context: {params: Promise<{id: string}>}) {
  return eventApi(request, async () => quoteEventPrice(eventIdValue((await context.params).id), (await eventBody(request)).couponCode));
}
