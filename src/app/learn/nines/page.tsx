import LearnPage, { learnMetadata } from '@/components/Learn/LearnPage';
import { SectionTitle } from '@/components/Site/Page';
import shared from '@/components/Learn/learn.module.css';
import { Dial, Budget, Chain } from './Explainer';
import { SeriesDiagram, ParallelDiagram } from './Diagrams';
import { NINES, WINDOWS, downtimeSeconds, fmtDuration } from './logic';
import styles from './explainer.module.css';

export const metadata = learnMetadata('nines');

const SRE_RISK = 'https://sre.google/sre-book/embracing-risk/';
const SRE_SLO = 'https://sre.google/sre-book/service-level-objectives/';

export default function Page() {
  return (
    <LearnPage slug="nines" intro={<>Everything on this page is arithmetic you can check. Start by moving the dial.</>}>
      <SectionTitle id="dial">The dial</SectionTitle>
      <div className={shared.prose}>
        <p>
          Availability is the share of the time (or of the requests) a service works. 99.9% sounds like nearly always. It is also
          0.1% of never, and 0.1% of a year is most of a working day. The dial does the multiplication; the words are how people
          say it in meetings.
        </p>
      </div>
      <Dial />
      <p className={shared.aside}>
        Each extra nine is ten times harder, not one notch. The step from 99.9 to 99.99 is the step from a bad afternoon a year
        to one meeting a year, and the engineering to close it is not ten percent more.
      </p>

      <SectionTitle id="budget">Error budgets</SectionTitle>
      <div className={shared.prose}>
        <p>
          Flip the number over. A 99.9% objective allows 0.1% failure, and that allowance has a name: the error budget. It is one
          minus the objective, over the window the objective is measured on. For 99.9% over 30 days that is 43 minutes of total
          outage, or the same amount spread thin as individual failed requests, which is how it is usually measured.
        </p>
        <p>
          It is a budget in the ordinary sense. You can spend it on a risky deploy, a migration, an incident you did not plan.
          Google&apos;s SRE book pairs it with a policy: while there is budget left, ship; when it is spent, feature work stops
          and the team ships reliability until the window rolls on and the budget refills. The number turns an argument (ship it
          versus keep it up) into something both sides can read.
        </p>
      </div>
      <Budget />
      <p className={shared.source}>
        The error budget and the policy around it are from Site Reliability Engineering (O&apos;Reilly, 2016), the chapters{' '}
        <a href={SRE_RISK}>Embracing Risk</a> and <a href={SRE_SLO}>Service Level Objectives</a>, free to read at sre.google.
      </p>

      <SectionTitle id="composition">Composition, the part people get wrong</SectionTitle>
      <div className={shared.prose}>
        <p>
          Your service is never alone. A request goes through DNS, a CDN, a load balancer, your code, a database, usually a
          cache. Each is up most of the time, and the request only works if all of them are. For independent things that must
          all happen, probabilities multiply, so the availability of a chain is the product of its links, and a product of numbers
          below one only goes down.
        </p>
      </div>
      <div className={shared.figure}>
        <SeriesDiagram />
        <p className={shared.figureCaption}>
          In series: 0.999 × 0.999 × 0.999 = 0.9970, so 99.7%. About 26 hours a year, when each link alone promised under nine.
        </p>
      </div>
      <div className={shared.prose}>
        <p>
          Redundancy runs the other way. If two copies fail independently and one is enough, the pair is down only when both
          are: 1 minus 0.01 × 0.01, which is 99.99%. Two cheap replicas at two nines make four, on paper.
        </p>
      </div>
      <div className={shared.figure}>
        <ParallelDiagram />
        <p className={shared.figureCaption}>In parallel: 1 minus (0.01 × 0.01) = 0.9999, so 99.99%. Fifty two minutes a year, if the two never fail together.</p>
      </div>
      <div className={shared.prose}>
        <p>
          The paper assumption is independence, and it is the one that breaks in real outages. Two replicas in one region share
          the region. Two regions behind one DNS name share the name. Everything shares the deploy pipeline that pushed the bad
          config to both at once. A shared dependency is not inside the parallel block; it is a serial link in front of it, and
          it belongs in the chain.
        </p>
        <p>Here is a usual stack. Change the targets, add copies, remove what you do not run, and watch the product.</p>
      </div>
      <Chain />
      <p className={shared.aside}>
        The useful habit: before promising a number, list every link a request touches and multiply. If the product is below
        the promise, no amount of work on your own code gets you there.
      </p>

      <SectionTitle id="sla">What SLAs really say</SectionTitle>
      <div className={shared.prose}>
        <p>
          An SLA is the contract version of all this, and it is worth reading one to the end. The published cloud SLAs do not
          promise the service will be up. They promise that if measured uptime in a month falls below a threshold, you may
          claim a service credit: a percentage of that month&apos;s bill for that service, usually capped, usually only if you
          file the claim yourself within a deadline, and with exclusions for maintenance, for anything you caused and for
          anything they call outside their control. Your lost revenue is not in the formula. An SLA is a price list for
          downtime, not a guarantee of uptime.
        </p>
        <p>
          Two rules follow. Your internal objective must be stricter than any SLA you sign, so that an ordinary bad month
          does not put you in breach with no margin to notice; the SRE book calls this keeping a safety margin. And nobody
          downstream reads your objective: they build on whatever reliability you actually deliver. The same chapter tells of
          Google&apos;s Chubby lock service, which was so reliable that teams assumed it never failed, so SRE scheduled planned
          outages to bring it back down to its objective before the dependents did it to themselves.
        </p>
      </div>
      <p className={shared.source}>
        SLA versus SLO, the safety margin and the Chubby planned outages are in the chapter{' '}
        <a href={SRE_SLO}>Service Level Objectives</a> of the SRE book. The description of cloud SLAs is general; read the one
        you are signing, the terms vary by vendor and by service.
      </p>

      <SectionTitle id="table">The table</SectionTitle>
      <div className={styles.tableWrap}>
        <table className={shared.table}>
          <thead>
            <tr>
              <th scope="col">Target</th>
              {WINDOWS.map((w) => (
                <th key={w.key} scope="col" className={w.key === 'week' ? styles.week : undefined}>
                  {w.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {NINES.map((n) => (
              <tr key={n.pct}>
                <td className={`${shared.num} ${styles.tableCell}`}>
                  {n.pct}%<span className={styles.tableWords}>{n.words}</span>
                </td>
                {WINDOWS.map((w) => (
                  <td key={w.key} className={`${shared.num} ${styles.tableCell} ${w.key === 'week' ? styles.week : ''}`}>
                    {fmtDuration(downtimeSeconds(n.pct, w.seconds))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={shared.source}>
        Downtime is (1 minus availability) times the window, with a 7 day week, a 30 day month and a 365.25 day year. Published
        tables often use a 30.44 day month (a year over twelve), which gives 43.8 minutes for three nines where this one gives
        43.2. Seconds are shown to three figures, longer spans to the nearest minute or hour.
      </p>
    </LearnPage>
  );
}
