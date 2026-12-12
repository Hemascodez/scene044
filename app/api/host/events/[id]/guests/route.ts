import { eventApi, eventBody } from "@/lib/eventApi";
import { requireEventHost } from "@/lib/eventHostAccess";
import { eventIdValue } from "@/lib/hostedEventData";
import { hostEventGuests } from "@/lib/eventHostOperations";
import { addHostPaidGuest } from "@/lib/hostPaidGuests";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return eventApi(request, async () => {
    const id = eventIdValue((await context.params).id);
    await requireEventHost(request, id);
    return { guests: await hostEventGuests(id) };
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return eventApi(request, async () => {
    const id = eventIdValue((await context.params).id);
    const host = await requireEventHost(request, id);
    return addHostPaidGuest(id, await eventBody(request), host);
  });
}
