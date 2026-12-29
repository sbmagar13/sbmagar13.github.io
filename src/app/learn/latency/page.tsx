import LearnPage, { learnMetadata } from '@/components/Learn/LearnPage';
import { SectionTitle } from '@/components/Site/Page';
import shared from '@/components/Learn/learn.module.css';
import Explainer from './Explainer';
import { AMSTERDAM, FIBRE_KM_PER_S, RUNGS, SAN_FRANCISCO, SOURCES, rung } from './content';
import { fibreBetween, fmtHuman, fmtKm, fmtNs, fmtRatio, fmtRough, sig } from './logic';

export const metadata = learnMetadata('latency');

// Every number in the prose is computed from content.ts, so the text and
// the ladder cannot drift apart.
export default function Page() {
  const l1 = rung('l1');
  const branch = rung('branch');
  const l2 = rung('l2');
  const mutex = rung('mutex');
  const memory = rung('memory');
  const mem1mb = rung('mem1mb');
  const ssdrand = rung('ssdrand');
  const ssd1mb = rung('ssd1mb');
  const dc = rung('dc');
  const disk1mb = rung('disk1mb');
  const seek = rung('seek');
  const atlantic = rung('atlantic');
  const physics = fibreBetween(SAN_FRANCISCO, AMSTERDAM);
  const rows = [...RUNGS].sort((a, b) => a.ns - b.ns);

  return (
    <LearnPage
      slug="latency"
      intro={
        <>
          Thirteen published figures on one log scale, and a switch that stretches a nanosecond to a second so the gaps
          between them become minutes, days and years.
        </>
      }
    >
      <Explainer />

      <SectionTitle>CPU and memory</SectionTitle>
      <div className={shared.prose}>
        <p>
          The top of the ladder is inside the processor. An L1 cache reference takes about {fmtNs(l1.ns)}; light itself
          only gets about 30 cm in that time. L2, a larger cache a little further from the core, is about{' '}
          {fmtRatio(l2.ns / l1.ns)} times slower. A branch mispredict costs about {fmtNs(branch.ns)}: the core had
          guessed which way an <code>if</code> would go, guessed wrong, and throws away the work it had started. An
          uncontended mutex lock and unlock is about {fmtNs(mutex.ns)}, one atomic instruction each way; the figure says
          nothing about waiting for whoever else holds the lock, which is where the real time goes.
        </p>
        <p>
          Main memory is the first cliff. A reference is about {fmtNs(memory.ns)}, {fmtRatio(memory.ns / l1.ns)} times the
          L1 hit. DRAM sits centimetres away across a bus, it answers in rows, and the core cannot do much useful while it
          waits. That gap is the reason caches exist at all, and the reason the data a hot loop touches should be small
          and close together. Reading 1 MB sequentially from memory takes about {fmtNs(mem1mb.ns)}, only{' '}
          {fmtRatio(mem1mb.ns / memory.ns)} references&apos; worth of time for a million bytes, because the prefetcher sees
          the pattern and fetches ahead. Random access gets none of that help, which is why a linked list walk and an
          array scan over the same data are not the same program.
        </p>
      </div>

      <SectionTitle>Storage</SectionTitle>
      <div className={shared.prose}>
        <p>
          An SSD random read is about {fmtNs(ssdrand.ns)}: {fmtRatio(ssdrand.ns / memory.ns)} memory references to fetch
          one page from flash. Reading 1 MB sequentially from SSD takes about {fmtNs(ssd1mb.ns)}, so a whole megabyte in
          order costs about {fmtRough(ssd1mb.ns / ssdrand.ns)} random reads. Databases prefer large pages and
          append-only logs even on flash for that reason.
        </p>
        <p>
          Spinning disk is the second cliff. A seek, the head physically moving to another track, is about{' '}
          {fmtNs(seek.ns)}: {fmtRatio(seek.ns / ssdrand.ns)} times an SSD random read and {fmtRatio(seek.ns / memory.ns)}{' '}
          times a memory reference. Reading 1 MB sequentially from disk is about {fmtNs(disk1mb.ns)}, so one seek costs
          the time of reading about {sig(seek.ns / disk1mb.ns)} MB in order. Most classic storage design follows from that
          one ratio: B-trees with fat nodes, write-ahead logs, compaction, defragmentation. The page cache in your
          operating system exists so that most reads never reach either device.
        </p>
      </div>

      <SectionTitle>Network</SectionTitle>
      <div className={shared.prose}>
        <p>
          A round trip inside one datacenter is about {fmtNs(dc.ns)}: {fmtRatio(dc.ns / memory.ns)} memory references,
          or about {fmtRough(dc.ns / ssdrand.ns)} SSD reads. Nothing in the call is slow. It is serialisation, two
          kernels, a few switches and the other machine&apos;s scheduler, paid on the way out and again on the way back.
          This is the number that makes service calls expensive in a way the code does not show: a loop that calls
          another service once per item pays it on every iteration. It is why you batch (one call for a hundred rows
          instead of a hundred calls), why chatty protocols and N+1 queries hurt, and why a cache on another machine,
          however fast, is still a network round trip, about {fmtRatio(dc.ns / memory.ns)} times a lookup in local memory,
          which is why in-process caches exist too.
        </p>
        <p>
          The ocean is the last cliff. A packet from California to the Netherlands and back is about {fmtNs(atlantic.ns)}
          : {fmtRatio(atlantic.ns / dc.ns)} datacenter round trips, {fmtRatio(atlantic.ns / memory.ns)} memory references.
          Most of it is physics. The great circle from San Francisco to Amsterdam is about {fmtKm(physics.km)}, and light
          in glass fibre travels at about {FIBRE_KM_PER_S.toLocaleString('en-GB')} km/s, so the round trip could never
          be shorter than about {fmtNs(physics.ns)} even with a perfectly straight cable and nothing on the way. The rest
          is cables that are not straight, and routers. No software shortens the distance. The only move left is to put
          the server, or a copy of its answers, near the user, which is the whole business of content delivery networks
          and edge compute. It is also why a page that needs ten dependent round trips across an ocean takes over a second
          however fast every server involved is.
        </p>
        <p>
          The rungs in the signal colour on the ladder are yours: the round trip from this browser to three AWS regions
          in Europe, measured when the page loaded, next to the time light alone would need to reach Stockholm from
          where your clock says you are. The gap between those two is everything between you and the datacenter that is
          not the speed of light.
        </p>
        <p className={shared.aside}>
          The human scale is the old trick of the &quot;if a CPU cycle were a second&quot; tables: multiply everything by a
          thousand million. The ratios do not change, which is the point. The ladder is a log scale, so the rungs do not
          move either; only the names on them do.
        </p>
      </div>

      <SectionTitle>The numbers</SectionTitle>
      <table className={shared.table}>
        <thead>
          <tr>
            <th scope="col">Operation</th>
            <th scope="col">Time</th>
            <th scope="col">Human scale</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.table}</td>
              <td className={shared.num}>{fmtNs(r.ns)}</td>
              <td className={shared.num}>{fmtHuman(r.ns)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={shared.source}>
        Figures from <a href={SOURCES.chart.href}>{SOURCES.chart.label}</a>, which models the list{' '}
        <a href={SOURCES.dean.href}>Jeff Dean showed in 2007</a> and the table in{' '}
        <a href={SOURCES.norvig.href}>Peter Norvig&apos;s essay</a> as functions of the year; all values are rounded and
        &quot;about&quot; is implied throughout. The chart&apos;s one row left out here, sending 2 KB over a commodity
        network (about 44 ns in 2020), is a transfer time at a modelled bandwidth rather than a latency, so it does not
        belong on a ladder of waits. One soft figure: the chart&apos;s model gives 2.5 ms for a disk seek in 2020 and
        displays it as 2 ms; the 2 ms here is the figure as published and as usually quoted. Human scale multiplies every figure by a thousand million. Light in fibre: about{' '}
        {FIBRE_KM_PER_S.toLocaleString('en-GB')} km/s, the speed of light divided by the refractive index of silica glass,
        about 1.47. Your round trips: the smallest of three requests to each region&apos;s public DynamoDB health endpoint
        after a warm-up request, the same method the public cloud ping pages use.
      </p>
    </LearnPage>
  );
}
