import '@fontsource/poppins/500.css';
import '@fontsource/poppins/700.css';
import '@fontsource/ibm-plex-mono/500.css';
import { SELL_BEFORE_MONEY_RUNS_OUT, ADDA_THEME_CLASS } from '@/lib/addaEvents';
import { ADDA_REVIEW_PATH } from '@/lib/addaReview';
import { HostedTicketPage } from '@/components/scene/hosted/HostedTicketPage';

export default function AddaTicketDesignReview() {
  return <HostedTicketPage event={SELL_BEFORE_MONEY_RUNS_OUT} preview themeClass={ADDA_THEME_CLASS} printer="adda" previewHref={ADDA_REVIEW_PATH} />;
}
